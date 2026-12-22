// VD-121 to VD-123 (D-196): sign-in with a phone number and a PIN. A PIN is tried only on a phone that is bound to the
// number or has just entered its code, so a number alone opens, locks and tells nothing. The database counts and decides
// (0027); identity/api.ts makes every hash.
import { randomUUID } from "node:crypto";
import { Body, Controller, Delete, Get, Headers, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { type ErrorCode, isLoopback, loadConfig, systemClock, whole } from "@tribe/policy";
import { DraftProbeInput, NumberChangeInput, PinChangeInput, PinResetInput, RecoveryInput, SignInInput, SignUpInput, StartInput, TERMS_VERSION, validate, VerifyInput } from "@tribe/validators";
import { type Access, type Issued, accessKeys, issueAccess } from "./access/api";
import { deviceHash, HashSlots, Identity, isAdult, newCode, pinRefusal } from "./identity/api";
import { isIdempotencyKey } from "./inputs/api";
import { answer, command } from "./commands";
import { db, withActor } from "./db";
import { network } from "./http";
import { log } from "./log";
import { Refused, sendProblem } from "./problem";
import { refuseAfterReset, type Session, signedIn, strict, tokenHash } from "./session";

const cfg = loadConfig("api");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const slots = new HashSlots();
let keyed: Identity | undefined;
function identity(): Identity {
  if (!cfg.AUTH_PEPPER) throw new Refused("SIGN_IN_UNAVAILABLE");  // a loopback listener alone may start without it
  return (keyed ??= new Identity(cfg.AUTH_PEPPER));
}
function parsed<T>(schema: Parameters<typeof validate<T>>[0], body: unknown): T {
  const v = validate(schema, body); if (v.ok) return v.value;
  throw new Refused("VALIDATION_FAILED", { issues: v.issues });
}
const one = async (sql: string, values: unknown[]) => (await db().query(sql, values)).rows[0];
/** One statement on the caller's own rows. */
const mine = (s: Session, sql: string, values: unknown[] = []) => withActor(db(), s.ctx, async (c) => (await c.query(sql, values)).rows[0]);
const access = (who: Access, sessionEnds: Date): Issued =>
  issueAccess(accessKeys(cfg.ACCESS_TOKEN_KEYS, isLoopback(cfg.HOST)), who, { now: systemClock.now(), sessionEnds });
/** A refusal the caller can repeat later: the wait is in the header, as everywhere. */
const later = (res: Response, code: "RATE_LIMITED" | "PIN_LOCKED" | "NOT_ELIGIBLE", seconds: number): void =>
  sendProblem(res, code, {}, { "retry-after": String(seconds) });
const addressOf = (res: Response): string => identity().address(network(res.req.ip ?? ""));
type Row = { account_id: string; session_id: string; generation: string; expires_at: Date };
const sessionBody = (token: string, r: Row, shared: boolean) =>
  ({ sessionToken: token, accountId: r.account_id, expiresAt: r.expires_at.toISOString(),
    ...access({ accountId: r.account_id, sessionId: r.session_id, generation: Number(r.generation), shared }, r.expires_at) });
/** For the list of phones: the version that this one's app names, and the state or city that the edge saw it in. Anything else is left out. */
async function about(res: Response, token: string): Promise<void> {
  const said = (name: string, form: RegExp) => form.exec((name && res.req.get(name)) || "")?.[0];
  const version = said("x-app-version", /^[\w .()+-]{1,40}$/), place = said(cfg.PLACE_HEADER, /^[A-Za-z .&'()-]{2,60}$/);
  if (version || place) await one("select app.session_about($1,$2,$3)", [tokenHash(token), version, place]);
}

const PIN_TRY = "select * from app.pin_try($1,$2,$3,$4,$5)";
type Try = { account_id: string; pin_hash: string | null; phone_sealed: string; tries_left: number; wait_s: number; new_phone: boolean };
/** The value `next` made, the hash the PIN matched, and what to say when the account holds another hash by the time of the write. */
type Right<T> = { value: T; compared: string; changed: () => void };
/**
 * One counted try. After a right PIN `next` runs in the same hashing slot; undefined means the refusal has been sent. No
 * connection is held while a PIN is hashed, so the write that follows names `compared` and the database looks again.
 */
async function rightPin<T>(res: Response, pin: string, count: () => Promise<Try | undefined>, missing: ErrorCode, next: (t: Try, stored: string) => T | Promise<T>): Promise<Right<T> | undefined> {
  const wrong = (t: Try): void => sendProblem(res, "PIN_WRONG", { triesLeft: t.tries_left });
  const done = await slots.run(async () => {
    const t = await count(), compared = t?.pin_hash;
    const right = compared ? await identity().pinMatches(pin, compared) : false;
    // Ruling 59: what a phone that is new to the number missed counts at its address.
    const missed = t?.new_phone && compared && !right ? await one("select app.pin_missed($1,$2) as closed", [t.account_id, addressOf(res)]) : undefined;
    return { t, closed: missed?.closed === true, right: t && compared && right ? { value: await next(t, compared), compared, changed: () => wrong(t) } : undefined };
  });
  if (!done) later(res, "RATE_LIMITED", 1);
  else if (!done.t) sendProblem(res, missing);
  else {
    if (done.closed) log("address_alarm", { correlationId: res.locals.correlationId, wrong: "PIN", numbers: 200 });
    if (!done.t.pin_hash) later(res, "PIN_LOCKED", done.t.wait_s);
    else if (!done.right) wrong(done.t);
  }
  return done?.right;
}
/** False after the refusal of an easy PIN is sent. */
function goodPin(res: Response, pin: string, own: Parameters<typeof pinRefusal>[1]): boolean {
  const reason = pinRefusal(pin, own); if (reason) sendProblem(res, "PIN_TOO_EASY", { reason });
  return !reason;
}
/** The stored form of a new PIN, or undefined after the refusal is sent. */
async function newPin(res: Response, pin: string): Promise<string | undefined> {
  const stored = await slots.run(() => identity().newPin(pin)); if (!stored) later(res, "RATE_LIMITED", 1);
  return stored;
}
type Proof = { purpose: string; state: string; phone_sealed: string; known: boolean; extra_proof: boolean } | undefined;
const proofOf = (challenge: string, device: Buffer): Promise<Proof> => one("select * from app.code_proof($1,$2)", [challenge, device]);

@Controller("api/v1")
export class AuthController {
  /** The same answer for every number. */
  @Post("auth/start") async start(@Body() b: unknown, @Res() res: Response): Promise<void> {
    const { phone, device, purpose } = parsed(StartInput, b), keys = identity(), limit = whole(cfg, "SMS_DAILY_LIMIT");
    const review = phone === cfg.REVIEW_PHONE;  // the store reviewer's phone: a fixed code, no SMS
    const id = randomUUID(), code = review ? cfg.REVIEW_CODE : newCode(), { key, hashes, sealed } = keys.number(phone);
    const r = await one("select * from app.code_start($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [id, key, hashes, sealed, deviceHash(device), keys.codeHashes(id, code)[0], purpose, review ? null : keys.message(phone, code), limit]);
    // Said once a day for each stop, by the process that sent its last code. The person hears nothing of it: that would tell who has an account.
    if (r.closed) log("sms_day_stop", { correlationId: res.locals.correlationId, closed: r.closed, limit });
    if (!r.challenge_id) return later(res, "RATE_LIMITED", r.limited_s);
    if (review) log("review_sign_in", { correlationId: res.locals.correlationId });
    res.status(202).json({ challengeId: r.challenge_id, resendAfterS: r.resend_after_s });
  }
  @Post("auth/verify") async verify(@Body() b: unknown, @Res() res: Response): Promise<void> {
    const { challengeId, code, device } = parsed(VerifyInput, b);
    const r = await one("select * from app.code_verify($1,$2,$3,$4)", [challengeId, deviceHash(device), identity().codeHashes(challengeId, code), addressOf(res)]);
    if (r.alarm) log("address_alarm", { correlationId: res.locals.correlationId, wrong: "code", perHour: 300 });
    if (r.outcome === "gone") return sendProblem(res, "CODE_EXPIRED");
    if (r.outcome === "wrong") return sendProblem(res, "CODE_WRONG", { triesLeft: r.tries_left });
    res.status(200).json({ kind: r.outcome });
  }
  /** Sent again after a lost answer it says ACCOUNT_EXISTS, and the app signs in with the PIN on this now bound phone. */
  @Post("auth/sign-up") async signUp(@Body() b: unknown, @Res() res: Response): Promise<void> {
    const { challengeId, pin, birthDate, shared = false, ...v } = parsed(SignUpInput, b), device = deviceHash(v.device);
    const p = await proofOf(challengeId, device);
    if (p?.purpose !== "sign_in") return sendProblem(res, "CODE_EXPIRED");
    if (p.state === "used" || p.known) return sendProblem(res, "ACCOUNT_EXISTS");  // before a PIN is hashed for nothing
    const { wait } = await one("select app.age_wait($1,$2) as wait", [challengeId, isAdult(birthDate, systemClock.now())]);
    if (wait) return later(res, "NOT_ELIGIBLE", wait);
    if (!goodPin(res, pin, { phone: identity().phone(p.phone_sealed), birthDate })) return;
    const stored = await newPin(res, pin); if (!stored) return;
    const token = identity().newSession();
    const r = await one("select * from app.sign_up($1,$2,$3,$4,$5,$6,$7)", [challengeId, device, stored, TERMS_VERSION, tokenHash(token), shared, v.deviceName]);
    if (r.outcome !== "created") return sendProblem(res, r.outcome === "exists" ? "ACCOUNT_EXISTS" : "CODE_EXPIRED");
    await about(res, token);
    log("signed_in", { correlationId: res.locals.correlationId, created: true, shared });
    res.status(201).json(sessionBody(token, r, shared));
  }
  @Post("auth/sign-in") async signIn(@Body() b: unknown, @Res() res: Response): Promise<void> {
    const v = parsed(SignInInput, b), keys = identity(), device = deviceHash(v.device), address = addressOf(res);
    const [challenge, phones, missing] = v.kind === "code" ? [v.challengeId, null, "CODE_EXPIRED" as const] : [null, keys.number(v.phone).hashes, "CODE_NEEDED" as const];
    // A number and PIN that an older secret closed are closed again with today's, in this one moment the PIN is known.
    const right = await rightPin(res, v.pin, () => one(PIN_TRY, [challenge, phones, device, null, address]), missing, async (t, stored) => {
      if (keys.isToday(stored)) return [null, null, null, null];
      const { key, hashes, sealed } = keys.number(keys.phone(t.phone_sealed));
      return [key, hashes[0], sealed, await keys.newPin(v.pin)];
    });
    if (!right) return;
    const token = keys.newSession(), shared = v.kind === "code" && v.shared === true;
    const r = await one("select * from app.pin_passed($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
      [challenge, phones, device, address, right.compared, tokenHash(token), shared, v.deviceName, ...right.value]);
    if (!r) return sendProblem(res, missing);
    if (!r.session_id) return right.changed();
    await about(res, token);
    log("signed_in", { correlationId: res.locals.correlationId, created: false, shared });
    res.status(200).json(sessionBody(token, r, shared));
  }
  /** On any phone, after a code. No session comes back: the app signs in with the same challenge and the new PIN. */
  @Post("auth/pin-reset") async resetPin(@Body() b: unknown, @Res() res: Response): Promise<void> {
    const v = parsed(PinResetInput, b), device = deviceHash(v.device), p = await proofOf(v.challengeId, device);
    if (p?.purpose === "after_reset") {  // done before, and the answer was lost: a yes only for the PIN that is stored, and a counted try
      const same = await rightPin(res, v.newPin, () => one(PIN_TRY, [v.challengeId, null, device, null, addressOf(res)]), "CODE_EXPIRED", () => true);
      if (!same) return;
      const again = await one("select app.pin_again($1,$2,$3,$4) as same", [v.challengeId, device, addressOf(res), same.compared]);
      return void (again.same ? res.status(204).end() : same.changed());
    }
    if (p?.purpose !== "pin_reset") return sendProblem(res, "CODE_EXPIRED");
    if (p.extra_proof) return sendProblem(res, "PROOF_NEEDED");
    if (!goodPin(res, v.newPin, { phone: identity().phone(p.phone_sealed) })) return;
    const stored = await newPin(res, v.newPin); if (!stored) return;
    const { done } = await one("select app.pin_reset($1,$2,$3) as done", [v.challengeId, device, stored]);
    if (done) res.status(204).end(); else sendProblem(res, "CODE_EXPIRED");
  }
  /** The bearer is the session itself. An access token has no `endsAt`, so it can never renew itself. */
  @Post("auth/refresh") async refresh(@Headers("authorization") bearer: string, @Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    if (!s.endsAt) return sendProblem(res, "NOT_AUTHENTICATED");
    await about(res, bearer.slice("Bearer ".length));
    res.status(200).json(access(s, s.endsAt));
  }
  /** Help with a lost number or PIN: nothing changes on any account, and the answer never says whether there is one. */
  @Post("recovery-requests") async openRecovery(@Body() b: unknown, @Res() res: Response): Promise<void> {
    const { phone, device, reason } = parsed(RecoveryInput, b), { key, hashes, sealed } = identity().number(phone);
    const r = await one("select * from app.recovery_open($1,$2,$3,$4,$5)", [key, hashes, sealed, deviceHash(device), reason]);
    res.status(202).json({ requestId: r.request_id, state: r.request_state });
  }
}

async function draft(c: PoolClient, id: string | undefined) {
  const r = (await c.query("select id, title, created_at from app.draft_probes where id = $1", [id])).rows[0];
  return r ? { id: r.id, title: r.title, createdAt: r.created_at.toISOString() } : null;
}

@Controller("api/v1")
export class MeController {
  @Get("me") me(@Res() res: Response): void {
    const s = signedIn(res); if (s) res.status(200).json({ accountId: s.accountId, generation: s.generation, shared: s.shared });
  }
  /** Ends every other session, or with `endOnly` that one alone. No receipt is kept: even a hash of two PINs could be searched. */
  @Post("me/pin") async changePin(@Body() b: unknown, @Res() res: Response): Promise<void> {
    const s = await strict(res); if (!s?.endsAt) return;
    const { currentPin, newPin: wanted, endOnly = null } = parsed(PinChangeInput, b), address = addressOf(res);
    if (endOnly && (endOnly === s.sessionId || !(await mine(s, "select 1 from app.sessions where id = $1", [endOnly])))) return sendProblem(res, "NOT_FOUND");
    const own = await mine(s, "select phone_sealed from app.accounts"); if (!own) return sendProblem(res, "SESSION_EXPIRED");
    if (!goodPin(res, wanted, { phone: identity().phone(own.phone_sealed) })) return;  // before the try, so an easy choice costs none
    const right = await rightPin(res, currentPin, () => mine(s, PIN_TRY, [null, null, null, s.sessionId, address]), "SESSION_EXPIRED", () => identity().newPin(wanted));
    if (!right) return;
    const { epoch } = await mine(s, "select app.account_change($1,$2,$3,$4,null,$5) as epoch", [s.sessionId, address, right.compared, right.value, endOnly]);
    if (epoch === null) return sendProblem(res, "SESSION_EXPIRED");
    const generation = Number(epoch); if (!generation) return right.changed();
    res.status(200).json({ generation, ...access({ ...s, generation }, s.endsAt) });
  }
  /** The PIN, and a code entered on the new number. The old number gets one message; every session goes on. */
  @Post("me/number") async changeNumber(@Body() b: unknown, @Res() res: Response): Promise<void> {
    const s = await strict(res); if (!s) return;
    const { currentPin, challengeId } = parsed(NumberChangeInput, b), address = addressOf(res);
    await withActor(db(), s.ctx, refuseAfterReset);
    const right = await rightPin(res, currentPin, () => mine(s, PIN_TRY, [null, null, null, s.sessionId, address]), "SESSION_EXPIRED", () => true);
    if (!right) return;
    const { epoch } = await mine(s, "select app.account_change($1,$2,$3,null,$4,null) as epoch", [s.sessionId, address, right.compared, challengeId]);
    if (epoch === null) return sendProblem(res, "CODE_EXPIRED");
    if (Number(epoch)) res.status(204).end(); else right.changed();
  }
  @Get("me/sessions") async phones(@Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    const rows = await withActor(db(), s.ctx, async (c) => (await c.query(`select id, device_label, app_version, place, shared, created_at, last_seen_on::text, known_since
      from app.sessions where revoked_at is null and expires_at > now() order by created_at desc limit 100`)).rows);
    const since = rows.find((r) => r.id === s.sessionId)?.known_since;
    res.status(200).json({ items: rows.map((r) => ({ id: r.id, device: r.device_label, appVersion: r.app_version, place: r.place, shared: r.shared, current: r.id === s.sessionId, newer: r.known_since > since,
      createdAt: r.created_at.toISOString(), lastSeenOn: r.last_seen_on })) });
  }
  /** Another account's session and an unknown one are the same 404. Ending it again is the same 204. */
  @Delete("me/sessions/:id") async endOne(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const s = await strict(res); if (!s) return;
    const mine = UUID.test(id) && await withActor(db(), s.ctx, async (c) => (await c.query("select app.end_session($1, true) as mine", [id])).rows[0].mine);
    if (mine) res.status(204).end(); else sendProblem(res, "NOT_FOUND");
  }
  /** Sent again with its key it answers the same. The epoch moves inside, so the receipt and the new token belong to the new one. */
  @Post("me/sessions/revoke") async revoke(@Headers("idempotency-key") key: string | undefined, @Res() res: Response): Promise<void> {
    const s = await strict(res); if (!s?.endsAt) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    const { sessionId, endsAt } = s; let { generation } = s;
    try {
      answer(res, await command(s.ctx, { operation: "sessions.revoke", key, body: {} }, {
        effect: async (c) => {
          const { rows } = await c.query("select generation, set_config('try.session_epoch', generation::text, true) from app.revoke_other_sessions($1)", [sessionId]);
          generation = Number(rows[0].generation);
          return { status: 200, ref: {} };
        },
        // One transaction writes one time everywhere, so the receipt's time finds the sessions that its call ended.
        render: async (c) => ({ generation, ...access({ ...s, generation }, endsAt), ...(await c.query(`select count(*)::int as revoked from app.sessions s
          join app.idempotency_keys k on k.created_at = s.revoked_at where k.operation = 'sessions.revoke' and k.key = $1`, [key])).rows[0] }),
      }));
    } catch (e) { if ((e as { code?: string }).code === "42501") return sendProblem(res, "SESSION_EXPIRED"); throw e; }
  }
  /** Sign out. A personal phone stays bound, so it comes back with the PIN alone. */
  @Post("me/session/end") async end(@Headers("idempotency-key") key: string | undefined, @Res() res: Response): Promise<void> {
    const s = await strict(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    await withActor(db(), s.ctx, (c) => c.query("select app.end_session($1)", [s.sessionId]));
    res.status(200).json({ ended: true });
  }
  @Get("me/draft-probes") async drafts(@Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    const rows = await withActor(db(), s.ctx, async (c) => (await c.query("select id, title, created_at from app.draft_probes order by created_at desc limit 50")).rows);
    res.status(200).json({ items: rows.map((r) => ({ id: r.id, title: r.title, createdAt: r.created_at.toISOString() })) });
  }
  @Get("me/draft-probes/:id") async draft(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    if (!UUID.test(id)) return sendProblem(res, "NOT_FOUND");
    const r = await withActor(db(), s.ctx, (c) => draft(c, id));
    if (!r) return sendProblem(res, "NOT_FOUND");
    res.status(200).json(r);
  }
  @Post("me/draft-probes") async makeDraft(@Headers("idempotency-key") key: string | undefined, @Body() b: unknown, @Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    const value = parsed(DraftProbeInput, b);
    const out = await command(s.ctx, { operation: "draft_probe.create", key, body: value }, {
      effect: async (c) => ({ status: 201, ref: { id: (await c.query("insert into app.draft_probes (account_id, title) values ($1, $2) returning id", [s.accountId, value.title])).rows[0].id } }),
      render: (c, ref) => draft(c, ref.id),
    });
    answer(res, out);
  }
}
