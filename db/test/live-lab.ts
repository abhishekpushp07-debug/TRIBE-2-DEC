// The live page's lab (VD-913): an API on a database of its own, watch records written as the API writes them, and figures read as
// a member of staff reads them.
import { randomInt, randomUUID } from "node:crypto";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";
import { type Served, served } from "./safety-api.ts";
import { type Answer, type Lab, type Row, type Staff, rowsOf } from "./safety-kit.ts";

const TICKETS = "live-page-ticket-key-for-tests-only-00";
export const WATCHER_KEY = "live-page-watcher-key-for-tests-only-0";
const desk = ticketDesk(TICKETS);
/** The ticket of a new guest. */
export const guestTicket = (viewer: string): string =>
  desk.make({
    viewer,
    member: false,
    grown: false,
    beacons: 8000,
    expires: Math.floor(Date.now() / 1000) + 3600,
  });
export const liveLab = (tag: string, env: Record<string, string> = {}): Promise<Served> =>
  served(tag, { VIEWER_TICKET_KEYS: TICKETS, ...env });

/** One watch record: what is left out is a play that began well and goes on. */
export interface Told {
  viewer?: string;
  episode?: string;
  ms?: number;
  play?: number;
  watched?: number;
  start?: number | null;
  stall?: number;
  outcome?: "playing" | "finished" | "left" | "failed";
  region?: string | null;
  app?: string | null;
  net?: string | null;
  phone?: string | null;
  supplier?: string | null;
}
const PLAIN = {
  watched: 30_000,
  start: 400,
  stall: 0,
  outcome: "playing",
  region: "MH",
  app: "1.4.0",
  net: "4g:jio",
  phone: "mid",
  supplier: "cloudfront",
};
const COLUMNS = [
  ["uuid", "viewer"],
  ["uuid", "episode"],
  ["uuid", "id"],
  ["bigint", "ms"],
  ["bigint", "play"],
  ["integer", "watched"],
  ["integer", "played"],
  ["integer", "from"],
  ["integer", "to"],
  ["integer", "start"],
  ["integer", "stall"],
  ["smallint", "quality"],
  ["smallint", "cover"],
  ["text", "source"],
  ["text", "first"],
  ["text", "outcome"],
  ["text", "share"],
  ["text", "region"],
  ["text", "app"],
  ["text", "net"],
  ["text", "phone"],
  ["text", "supplier"],
  ["boolean", "counted"],
] as const;
const PLACES = COLUMNS.map(([type], i) => `$${i + 1}::${type}[]`).join(", ");
const SEND = `select app.beacons(${PLACES})`;
const whole = (told: Told, now: number): Row => {
  const row = { viewer: randomUUID(), episode: randomUUID(), ms: now, ...PLAIN, ...told };
  const fixed = { id: randomUUID(), quality: 540, cover: null, source: "feed", first: "feed" };
  const place = { played: row.watched, from: 0, to: row.watched, share: null, counted: true };
  return { play: randomInt(2 ** 47), ...fixed, ...place, ...row };
};
/** Writes records through the API's own door into the database, in batches as the API does. */
export async function feed(db: Lab, records: readonly Told[]): Promise<void> {
  const now = Date.now();
  for (let i = 0; i < records.length; i += 5000) {
    const rows = records.slice(i, i + 5000).map((told) => whole(told, now));
    const arrays = COLUMNS.map(([, name]) => rows.map((row) => row[name]));
    await db.as(null, SEND, arrays);
  }
}
/** Puts everything that has arrived into the last closed minute, where it can be split. */
export function intoLastMinute(db: Lab): Promise<Row[]> {
  const inside = "date_trunc('minute', now() - interval '5 seconds') - interval '30 seconds'";
  return db.admin(`update app.watch_events set at = ${inside}, happened = ${inside}`);
}
/** What an API process tells of itself every ten seconds: calls, errors and watch records. */
export const tell = (db: Lab, counts = [1000, 0, 0]): Promise<Row[]> =>
  db.as(null, "select app.live_report($1, $2, $3, $4)", [randomUUID(), ...counts]);

/** A member of staff with the page open. */
export async function onDuty(s: Served, role = "senior"): Promise<Staff> {
  const staff = await s.db.staff(role);
  const opened = await s.call("POST /staff/live", {}, staff);
  if (opened.status !== 201) throw new Error(`the page did not open: ${opened.status}`);
  return staff;
}
export const look = (s: Served, staff: Staff, more = ""): Promise<Answer> =>
  s.call(`GET /staff/live${more}`, null, staff);
/** The figures of an answer by name. */
export const figuresOf = ({ body }: Answer): Map<string, Row> =>
  new Map(rowsOf(body.figures).map((f) => [String(f.figure), f]));

/** 300 people watch, 1% of their time stopped. Of 200 tries 6 fail; 4 more fail at the first supplier and begin at the second. The
 * starts take 101 to 294 ms. */
export function crowd(): Told[] {
  const watching = { watched: 29_700, stall: 300 };
  const failed: Told = { watched: 0, start: null, outcome: "failed" };
  const plays = Array.from({ length: 194 }, (_, i) => ({ viewer: randomUUID(), play: i }));
  return [
    ...plays.map((play, i) => ({ ...watching, ...play, start: 101 + i })),
    ...plays.slice(0, 4).map((play) => ({ ...failed, ...play, ms: Date.now() - 2000 })),
    ...Array.from({ length: 6 }, () => failed),
    ...Array.from({ length: 106 }, () => ({ ...watching, start: null })),
  ];
}
export const CROWD = { viewers: 300, success: 97, start_p50: 197, start_p95: 285, stalls: 1 };
/** Two orders of an hour ago. */
export async function plantOrders(db: Lab): Promise<void> {
  const reviewer = await db.staff("reviewer");
  const receivedAt = new Date(Date.now() - 3_600_000).toISOString();
  for (const { id } of [await db.drama(), await db.drama()])
    await db.as(reviewer.id, "select app.order_enter($1)", [{ kind: "drama", id, receivedAt }]);
}
/** Two orders, seven jobs of which the oldest waits seven minutes, and two meters: 13,000 rupees. */
export async function plantOthers(db: Lab): Promise<void> {
  await plantOrders(db);
  await db.admin(
    `insert into app.outbox_events (topic, subject_id, payload, op_key, run_after)
       select 'code.send', gen_random_uuid(), '{}', 'live-page-' || n, now() - make_interval(secs => 60 * n) from generate_series(1, 7) n`,
  );
  await db.worker(
    `insert into app.spend_days (day, item, spent_paise) select (now() at time zone 'Asia/Kolkata')::date, item, paise
       from (values ('delivery', 1234500), ('messages', 65500)) m (item, paise)`,
  );
}

const at = (list: readonly string[], i: number): string => list[Math.floor(i) % list.length] ?? "";
export interface Someone extends Told {
  /** The value this person has in each way of the splits. */
  names: Record<string, string>;
}
type Names = Someone["names"];
/** People whose version, network, operator, state, supplier and class are spread so that each pair of ways meets. */
export const spread = (n: number, fails: (i: number, names: Names) => boolean): Someone[] =>
  Array.from({ length: n }, (_, i) => {
    const [net, carrier] = [at(["4g", "5g", "wifi"], i / 4), at(["jio", "airtel", "vi"], i / 12)];
    const rest = {
      app: at(["1.4.0", "1.4.1", "1.4.2", "1.3.9"], i),
      region: at(["MH", "UP", "KA", "TN", "BR"], i / 36),
      supplier: at(["cloudfront", "bunny"], i / 180),
      phone: at(["low", "mid", "high"], i / 360),
    };
    const names = { ...rest, net, carrier };
    const setting = { ...rest, net: `${net}:${carrier}`, names };
    if (fails(i, names)) return { ...setting, watched: 0, start: null, outcome: "failed" };
    const times = { start: i % 10 === 0 ? 2500 : 300, stall: i % 5 === 0 ? 1000 : 0 };
    return { ...setting, watched: 29_000, ...times };
  });
