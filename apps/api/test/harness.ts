// Black-box harness: spawn the built API as a real process on a free port and capture every log line.
import { spawn, type ChildProcess } from "node:child_process";
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:net";
import { availableParallelism, loadavg } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { type Client, Pool } from "pg";
import * as policy from "@tribe/policy";
export const MAIN = join(__dirname, "..", "src", "main.js");
export async function freePort(): Promise<number> {
  return new Promise((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(() => ok(typeof a === "object" && a ? a.port : 0)); }); });
}
export type Api = { url: string; logs: string[]; proc: ChildProcess; exited: Promise<number | null>; stop: () => Promise<void> };
export async function startApi(env: Record<string, string | undefined> = {}, waitReady = true): Promise<Api> {
  const port = await freePort();
  const full: Record<string, string> = {};
  for (const [k, v] of Object.entries({ ...process.env, PORT: String(port), HOST: "127.0.0.1", API_ENABLE_TEST_PROBE: "1",
    CORS_ALLOWLIST: "https://allowed.example.invalid", AUTH_PEPPER: PEPPER, RATE_LIMIT_PER_MIN: "600", RATE_LIMIT_IP_PER_MIN: "2400", RATE_LIMIT_MAX_KEYS: "1000", ...env })) if (v !== undefined) full[k] = v;
  // This compatibility option belongs to the parent test harness only.
  const entry = full.API_ENABLE_TEST_PROBE === "1" ? join(__dirname, "..", "src", "testing", "probe.module.js") : MAIN;
  delete full.API_ENABLE_TEST_PROBE;
  const proc = spawn(process.execPath, [entry], { env: full, stdio: ["ignore", "pipe", "pipe"] });
  const logs: string[] = [];
  const grab = (b: Buffer) => logs.push(...b.toString().split("\n").filter(Boolean));
  proc.stdout!.on("data", grab); proc.stderr!.on("data", grab);
  const exited = new Promise<number | null>((ok) => proc.on("exit", (c) => ok(c)));
  const url = `http://127.0.0.1:${port}`;
  if (waitReady) {
    for (let i = 0; i < 1200; i++) {  // a minute: on a crowded machine ten seconds were not enough, and the test then talked to nobody
      if (logs.some((l) => l.includes('"msg":"listening"'))) break;
      if (proc.exitCode !== null) break;
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  return { url, logs, proc, exited, stop: async () => { if (proc.exitCode === null) { proc.kill("SIGTERM"); await exited; } } };
}

/** A signed-in phone, made in the database as sign-in makes one. The same name twice is two phones of one account. */
export async function member(user: Pool, name = randomUUID()): Promise<{ token: string; accountId: string; sessionId: string }> {
  const token = randomBytes(32).toString("base64url");
  const row = (await user.query("select account_id, session_id from app.sign_in('https://issuer.test',$1,null,$2,false,3600)",
    [name, createHash("sha256").update(token).digest()])).rows[0];
  return { token, accountId: row.account_id, sessionId: row.session_id };
}

/** Every row an account has in any table, to compare before and after. `admin` sees through row security; `but` names tables and columns that may change. */
export async function rowsOf(admin: Client, account: string, but: string[] = []): Promise<[string, unknown[]][]> {
  const places = await admin.query(`select table_name as name, column_name as field from information_schema.columns where table_schema = 'app' and table_name <> all ($1)
    and (column_name in ('account_id', 'owner_id', 'actor_id') or table_name = 'accounts' and column_name = 'id') order by 1, 2`, [but]);
  const all: [string, unknown[]][] = [];
  for (const { name, field } of places.rows) {
    const { rows } = await admin.query(`select to_jsonb(t) - $2::text[] as row from app.${name} t where ${field} = $1 order by 1`, [account, but]);
    if (rows.length) all.push([name, rows]);
  }
  return all;
}

/** Synthetic: signs nothing real. The API and the reader of the sealed SMS row share it. */
export const PEPPER = "synthetic-pepper-for-tests-only-0000";
/** Every field a sign-in answer can carry. A test reads the ones its own answer has. */
type Said = Record<"code" | "title" | "reason" | "state" | "kind" | "opensAt" | "expiresAt" | "challengeId" | "requestId" | "accountId" | "sessionToken" | "accessToken", string> & { triesLeft: number; revoked: number; generation: number;
  items: { id: string; device: string | null; appVersion: string | null; place: string | null; current: boolean; newer: boolean; lastSeenOn: string }[] };
type Reply = { status: number; wait: string | null; text: string; body: Said };
/** The answer without its correlation id, so two answers can be compared. */
export async function readAnswer(r: globalThis.Response): Promise<Reply> {
  const text = await r.text(), { correlationId: _id, ...body } = JSON.parse(text || "{}");
  return { status: r.status, wait: r.headers.get("retry-after"), text, body };
}
/** Calls one process with this access token until its phone is refused: five seconds at most (ruling 22). */
export async function untilRefused(url: string, token: string): Promise<{ ms: number; reason: string }> {
  const started = performance.now(), headers = { authorization: `Bearer ${token}` };
  for (;;) {
    const { status, body } = await readAnswer(await fetch(url + "/api/v1/me", { headers })), ms = performance.now() - started;
    if (status === 401) return { ms, reason: body.reason };
    if (ms > 5_000) throw new Error("still open after five seconds");
    await new Promise((ok) => setTimeout(ok, 100));
  }
}
/** One phone in someone's hand, talking to one API process. The worker pool reads the sealed row an SMS would be sent from. */
export function handset(url: string, worker: Pool, phone = `+919${String(randomInt(1e9)).padStart(9, "0")}`) {
  const device = randomBytes(32).toString("base64url");
  /** What its app, or the edge on the way, adds to every request. */
  const headers: Record<string, string> = {};
  const post = async (path: string, body: unknown, token?: string, to = url): Promise<Reply> =>
    readAnswer(await fetch(to + path, { method: "POST", body: JSON.stringify(body),
      headers: { "content-type": "application/json", "idempotency-key": randomUUID(), ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } }));
  const start = (purpose = "sign_in", to = phone) => post("/api/v1/auth/start", { phone: to, device, purpose });
  const codeOf = async (challengeId: string, pepper = PEPPER): Promise<string> => {
    const c = await worker.connect();
    try {
      await c.query("begin"); await c.query("select set_config('try.worker_id','test-reader',true)");
      const row = (await c.query("select payload from app.outbox_events where topic = 'code.send' and subject_id = $1", [challengeId])).rows[0];
      await c.query("commit");
      return JSON.parse(policy.unsealAny(pepper, "sms", row.payload.sealed)).code;
    } finally { c.release(); }
  };
  const verify = (challengeId: string, code: string) => post("/api/v1/auth/verify", { challengeId, code, device });
  /** Asks for a code, reads it and enters it: the challenge id is now the proof for the next step. */
  const prove = async (purpose = "sign_in", to = phone): Promise<{ challengeId: string; kind: string }> => {
    const asked = await start(purpose, to); if (asked.status !== 202) throw new Error(`start ${asked.status}`);
    const { challengeId } = asked.body;
    return { challengeId, kind: (await verify(challengeId, await codeOf(challengeId))).body.kind };
  };
  const signUp = (challengeId: string, pin: string, more = {}) =>
    post("/api/v1/auth/sign-up", { challengeId, device, pin, birthDate: "1990-05-14", termsVersion: "2026-12", ...more });
  const join = async (pin: string, more = {}) => signUp((await prove()).challengeId, pin, more);
  const enter = (pin: string, to = url) => post("/api/v1/auth/sign-in", { kind: "bound", phone, device, pin }, undefined, to);
  /** On a phone the account does not know: the PIN after a code. */
  const enterCode = (challengeId: string, pin: string, to = url) =>
    post("/api/v1/auth/sign-in", { kind: "code", challengeId, device, pin }, undefined, to);
  const resetPin = (challengeId: string, newPin: string) => post("/api/v1/auth/pin-reset", { challengeId, device, newPin });
  return { phone, device, headers, post, start, codeOf, verify, prove, signUp, join, enter, enterCode, resetPin };
}

type TestDb = { urls: { app_user: string; app_worker: string; migrator: string }; drop: () => Promise<unknown> };
/** API processes on one database, phones that talk to the first, and the owner's view of rows no application role can see. */
export async function stage(db: TestDb, count: number, env: Record<string, string> = {}) {
  const worker = new Pool({ connectionString: db.urls.app_worker, max: 2 });
  const migrator = new Pool({ connectionString: db.urls.migrator, max: 1 });
  const apis = await Promise.all(Array.from({ length: count }, () => startApi({ DATABASE_URL: db.urls.app_user, ...env })));
  const secrets: string[] = [];
  const phone = (number?: string) => { const made = handset(apis[0]!.url, worker, number); secrets.push(made.phone.slice(3), made.device); return made; };
  const owner = async (sql: string, values: unknown[] = []): Promise<Record<string, unknown>[]> => {
    await migrator.query("begin");
    try {
      await migrator.query("select set_config('try.auth_op','sign_in',true)");
      const { rows } = await migrator.query(sql, values); await migrator.query("commit"); return rows;
    } catch (e) { await migrator.query("rollback"); throw e; }
  };
  const close = async () => { await Promise.all(apis.map((one) => one.stop())); await Promise.all([worker.end(), migrator.end()]); await db.drop(); };
  return { apis, urls: apis.map((one) => one.url), worker, phone, owner, secrets, close };
}

// TEST-DOUBLE(provider=payments-webhook, paid=yes): the provider is paid; its signature scheme is reproduced here.
/** Test-double signer (P004 O): HMAC-SHA256 over `${t}.${raw}`; no real provider keys exist in this repo. */
/** A time says something about this code only while the machine has a core to spare. When it has none, the report says that no time was checked. */
export function calm(t: TestContext): boolean {
  const load = loadavg()[0] ?? 0, cores = availableParallelism();
  if (load >= cores) t.diagnostic(`times not checked: load ${load.toFixed(1)} on ${cores} cores`);
  return load < cores;
}
export function signProbe(secret: string, t: number, raw: Buffer | string): string { return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.`).update(raw).digest("hex")}`; }
export function verifyProbe(secret: string, header: string | undefined, raw: Buffer | undefined, now: Date, toleranceS = 300): boolean {
  if (!secret || !header || !raw) return false;
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header); if (!m) return false;
  if (Math.abs(now.getTime() / 1000 - Number(m[1])) > toleranceS) return false;
  const want = Buffer.from(signProbe(secret, Number(m[1]), raw).split("v1=")[1]!, "hex");
  return timingSafeEqual(want, Buffer.from(m[2]!, "hex"));
}
