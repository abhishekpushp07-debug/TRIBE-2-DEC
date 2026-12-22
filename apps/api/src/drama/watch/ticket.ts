// VD-311: the viewer ticket. 42 bytes, signed with HMAC-SHA256 and checked in memory, so a beacon needs no lookup to know
// its viewer. It names an account or a guest, and carries what the hot path must know about them.
import {
  createHash,
  createHmac,
  createSecretKey,
  type KeyObject,
  timingSafeEqual,
} from "node:crypto";
import type { Request, Response } from "express";
import type { PoolClient, QueryResultRow } from "pg";
import { db, withActor, withoutActor } from "../../db";
import { Refused } from "../../problem";
import type { Session } from "../../session";
import { Refusal } from "./answer";
import { now } from "./limit";

export interface Claims {
  viewer: string;
  member: boolean;
  /** The age step was done on this device. */
  grown: boolean;
  /** The history was paused when the ticket was made. What decides for a record is the span of its own time (0019). */
  paused: boolean;
  /** How many records a day this viewer may send. */
  beacons: number;
  /** Unix second. */
  expires: number;
}
export interface TicketDesk {
  make: (claims: Claims) => string;
  /** Whatever a good signature says, expired or not. */
  read: (text: string) => Claims | null;
  live: (text: string) => Claims | null;
  /** A guest's ticket brings the same guest back for 90 days after it ran out. */
  guest: (text: string) => Claims | null;
  /** Any small value under the same keys, for the phone to hand back unread. `kind` keeps one use apart from another. */
  seal: (kind: string, value: unknown) => string;
  unseal: (kind: string, text: unknown) => unknown;
}

const VERSION = 1;
const BODY = 25;
const MAC = 17; // 42 bytes are exactly 56 characters: none has spare bits, so no changed ticket reads the same
const LENGTH = 56;
const COMEBACK = 90 * 86_400;

interface Key {
  id: number;
  secret: KeyObject;
}
/** "new" or "new,old": the first signs, both are accepted. */
function parseKeys(value: string): Key[] {
  const keys = value.split(",");
  if (keys.length > 2 || keys.some((k) => k.length < 32))
    throw new Error("Invalid VIEWER_TICKET_KEYS");
  return keys.map((k) => ({
    id: createHash("sha256").update(k).digest().readUInt8(0),
    secret: createSecretKey(k, "utf8"),
  }));
}
const mac = (key: Key, body: Buffer) =>
  createHmac("sha256", key.secret).update(body).digest().subarray(0, MAC);

function sameText(a: string, b: string): boolean {
  const [one, two] = [Buffer.from(a), Buffer.from(b)];
  return one.length === two.length && timingSafeEqual(one, two);
}

function pack(c: Claims, keyId: number): Buffer {
  const b = Buffer.alloc(BODY);
  b.writeUInt8(VERSION, 0);
  b.writeUInt8(Number(c.member) | (Number(c.grown) << 1) | (Number(c.paused) << 2), 1);
  b.write(c.viewer.replaceAll("-", ""), 2, "hex");
  b.writeUInt32BE(c.expires, 18);
  b.writeUInt16BE(c.beacons, 22);
  b.writeUInt8(keyId, 24);
  return b;
}
function unpack(b: Buffer): Claims {
  const flags = b.readUInt8(1);
  const id = b.toString("hex", 2, 18);
  const viewer = `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
  return {
    viewer,
    member: (flags & 1) !== 0,
    grown: (flags & 2) !== 0,
    paused: (flags & 4) !== 0,
    beacons: b.readUInt16BE(22),
    expires: b.readUInt32BE(18),
  };
}

function sealer(keys: readonly Key[], first: Key): Pick<TicketDesk, "seal" | "unseal"> {
  const proofOf = (key: Key, kind: string, body: string) =>
    mac(key, Buffer.from(`${kind}.${body}`)).toString("base64url");
  return {
    seal: (kind, value) => {
      const body = Buffer.from(JSON.stringify(value)).toString("base64url");
      return `${body}.${proofOf(first, kind, body)}`;
    },
    unseal: (kind, text) => {
      const [body = "", proof = "", ...rest] = typeof text === "string" ? text.split(".") : [];
      const good = keys.some((key) => sameText(proofOf(key, kind, body), proof));
      if (rest.length > 0 || !good) return null;
      const value: unknown = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
      return value;
    },
  };
}
export function ticketDesk(setting: string): TicketDesk {
  const keys = parseKeys(setting);
  const read = (text: string): Claims | null => {
    if (text.length !== LENGTH) return null;
    const all = Buffer.from(text, "base64url");
    if (all.length !== BODY + MAC || all.readUInt8(0) !== VERSION) return null;
    const body = all.subarray(0, BODY);
    const named = keys.filter((k) => k.id === all.readUInt8(BODY - 1)); // one byte: two keys can share it
    const good = named.some((key) => timingSafeEqual(mac(key, body), all.subarray(BODY)));
    return good ? unpack(body) : null;
  };
  const until = (text: string, late: number): Claims | null => {
    const claims = read(text);
    return claims && claims.expires + late > now() / 1000 ? claims : null;
  };
  const [first] = keys;
  if (!first) throw new Error("Invalid VIEWER_TICKET_KEYS");
  return {
    make: (claims) => {
      const body = pack(claims, first.id);
      return Buffer.concat([body, mac(first, body)]).toString("base64url");
    },
    ...sealer(keys, first),
    read,
    live: (text) => until(text, 0),
    guest: (text) => {
      const claims = until(text, COMEBACK);
      return claims?.member === false ? claims : null;
    },
  };
}

const state: { desk: TicketDesk | null } = { desk: null };
/** Called once at boot. Empty: no tickets, so no beacons and no guest history. A bad setting throws by its name. */
export function openTickets(setting: string): void {
  state.desk = setting === "" ? null : ticketDesk(setting);
}
export const tickets = (): TicketDesk | null => state.desk;
export function openDesk(): TicketDesk {
  if (!state.desk) throw new Refusal("PLAYBACK_UNAVAILABLE", 30);
  return state.desk;
}
const HEADER = "x-viewer-ticket";
export const ticketText = (req: Request): string => String(req.headers[HEADER] ?? "");

/** A phone that was away sends its records with the ticket it had; they count when they are from before that ticket's end. */
const LATE = 8 * 86_400;
export function lateTicket(req: Request): Claims {
  const claims = openDesk().read(ticketText(req));
  if (!claims || claims.expires + LATE < now() / 1000) throw new Refusal("TICKET_INVALID");
  return claims;
}
/** The Indian state, as the edge works it out from the address; the address itself is never kept. */
export function regionOf(req: Request): string | null {
  const region = String(req.headers["cloudfront-viewer-country-region"]);
  const inIndia = req.headers["cloudfront-viewer-country"] === "IN";
  return inIndia && /^[A-Z]{2}$/u.test(region) ? region : null;
}

export interface Caller {
  viewer: string;
  session?: Session;
  grown: boolean;
}
const isSession = (value: unknown): value is Session => typeof value === "object" && value !== null;
export function sessionOf(res: Response): Session | undefined {
  const held: unknown = res.locals.session;
  return isSession(held) ? held : undefined;
}
/** A bearer that opens nothing is refused with the reason it ended; it never makes its phone a guest. */
export function refuseEnded(res: Response): void {
  const refused: unknown = res.locals.sessionRefused;
  if (refused === undefined) return;
  const reason = refused instanceof Object && "reason" in refused ? refused.reason : undefined;
  throw new Refused("SESSION_EXPIRED", { reason });
}

/** Every ticket that opens nothing gets the one answer TICKET_INVALID, an empty one too; NOT_AUTHENTICATED is for who has none. */
function guestOf(req: Request, claims: Claims | null): Caller {
  if (req.headers[HEADER] === undefined) throw new Refusal("NOT_AUTHENTICATED");
  if (!claims) throw new Refusal("TICKET_INVALID");
  if (claims.member) throw new Refusal("NOT_AUTHENTICATED");
  return { viewer: claims.viewer, grown: claims.grown };
}
/** Who is watching: the live session's account, else the guest of a live ticket. */
export function caller(req: Request, res: Response): Caller {
  const claims = state.desk?.live(ticketText(req)) ?? null;
  const session = sessionOf(res);
  if (session) return { viewer: session.accountId, session, grown: claims?.grown === true };
  refuseEnded(res);
  return guestOf(req, claims);
}

/** One transaction as this viewer: row security shows the viewer's own rows, and the account's when there is a session. */
export function asViewer<T>(
  who: Omit<Caller, "grown">,
  fn: (c: PoolClient) => Promise<T>,
): Promise<T> {
  const bound = async (c: PoolClient) => {
    await c.query("select set_config('try.viewer_id', $1, true)", [who.viewer]);
    return fn(c);
  };
  return who.session ? withActor(db(), who.session.ctx, bound) : withoutActor(db(), bound);
}
/** One statement without a transaction around it: a function that binds the caller itself, from its first four values. */
export async function callAs<Row extends QueryResultRow>(
  { session, viewer }: Omit<Caller, "grown">,
  text: string,
  values: readonly unknown[],
): Promise<Row[]> {
  const who = [session?.ctx.actorId, session?.ctx.sessionEpoch, session?.sessionId, viewer];
  return (await db().query<Row>(text, [...who, ...values])).rows;
}
