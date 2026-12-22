// Copyright claims as the claimant, the staff and the worker's clock make them, for every test of VD-709.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Drama, Lab, Row } from "./safety-kit.ts";

const DAY = 86_400_000;
interface Told {
  kind?: "drama" | "episode";
  /** The member who claims; nobody is a guest. */
  who?: string | null;
  mail?: string;
  /** What the API adds for the function (0214). */
  more?: object;
}
/** One claim as the API files it; answers its number. */
export async function claim(db: Lab, ids: string[], told: Told = {}): Promise<string> {
  const { kind = "episode", who = null, mail = "a", more = {} } = told;
  const receipt = `R${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
  const said = { work: "My film", proof: "https://example.invalid/film" };
  const row = { receipt, key: randomUUID(), hash: "a".repeat(64), kind, ids, ...said, ...more };
  const sql = "select outcome from app.file_claim($1, '\\x00', $2, '{}')";
  const [filed] = await db.as(who, sql, [row, Buffer.from(mail)]);
  assert.equal(filed?.outcome, "filed");
  return receipt;
}

interface Decision {
  decision: string;
  role: string;
}
/** The staff's decision on the open case of a target, a reviewer's unless it says who; answers the case. */
export async function decide(db: Lab, id: string, how: string | Decision): Promise<string> {
  const { decision, role } = typeof how === "string" ? { decision: how, role: "reviewer" } : how;
  const staff = await db.staff(role);
  const open =
    "select id, version from app.cases where target_id = $1 and state in ('open', 'acknowledged')";
  const [c] = await db.admin(open, [id]);
  assert.ok(c);
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  const sql = "select app.case_decide($1, $2, $3, true)";
  await db.as(staff.id, sql, [c.id, Number(c.version) + 1, decision]);
  return String(c.id);
}

/** A full claim as anybody sends it to the API. */
export const claimBody = (ids: string[], more: object = {}): object => ({
  kind: "episode",
  ids,
  work: "My film of 2024",
  proof: "https://example.invalid/film",
  claimant: { name: "Marker Person", address: "Marker Street 7", email: "marker@example.invalid" },
  goodFaith: true,
  accurate: true,
  signature: "Marker Person",
  ...more,
});
/** A creator's full answer to a claim. */
export const answerBody = (more: object = {}): object => ({
  text: "It is my own work",
  proof: "https://example.invalid/raw-files",
  accurate: true,
  contact: { name: "Other Person", address: "Other Street", email: "other@example.invalid" },
  signature: "Other Person",
  ...more,
});

const TARGETS = `select t.* from app.claim_targets t join app.claims c on c.id = t.claim_id
  where c.receipt = $1 order by t.id`;
/** The rows of a claim, one for each thing it names. */
export const targets = (db: Lab, receipt: string): Promise<Row[]> => db.admin(TARGETS, [receipt]);
export const states = async (db: Lab, receipt: string): Promise<string[]> =>
  (await targets(db, receipt)).map((t) => String(t.state));
/** The numbers of the episodes that a guest sees. */
export const playable = async (db: Lab, d: Drama): Promise<number[]> => {
  const sql = "select number from app.episodes where drama_id = $1 order by number";
  return (await db.as(null, sql, [d.id])).map((r) => Number(r.number));
};
export const withdraw = async (db: Lab, receipt: string): Promise<boolean> =>
  (await db.as(null, "select app.claim_withdraw($1) as done", [receipt]))[0]?.done === true;
/** The worker's round, `days` from now; answers how many came back. */
export const giveBack = async (db: Lab, days: number): Promise<number> => {
  const at = new Date(Date.now() + days * DAY);
  const [r] = await db.worker("select app.return_claims($1) as n", [at]);
  return Number(r?.n);
};
/** An order of a court on an episode as staff enter it. */
export async function order(db: Lab, staff: string, more: object): Promise<Row> {
  const row = { kind: "episode", receivedAt: new Date(), ...more };
  const [entered] = await db.as(staff, "select * from app.order_enter($1)", [row]);
  assert.ok(entered);
  return entered;
}
/** Gives a drama's channel its handle: without one it has no public page. */
export const named = (db: Lab, { channel }: Drama): Promise<Row[]> =>
  db.admin("insert into app.handles (handle, channel_id) values ($1, $2)", [
    `c${channel.replaceAll("-", "").slice(-20)}`,
    channel,
  ]);
/** Asks until the answer is there: a public page may stand in a process for a few seconds after a change (VD-104). */
export async function until(right: () => Promise<boolean>): Promise<void> {
  const last = Date.now() + 15_000;
  while (!(await right())) {
    assert.ok(Date.now() < last, `not within 15 seconds: ${String(right)}`);
    await new Promise((ok) => setTimeout(ok, 200));
  }
}
/** What was written to one side about a claim, oldest first. A guest is nobody. */
export const told = async (db: Lab, receipt: string, who: string | null): Promise<string[]> => {
  const sql = `select n.kind from app.notices n join app.claim_targets t on t.id = n.claim_target_id
    join app.claims c on c.id = t.claim_id where c.receipt = $1 and n.owner_id is not distinct from $2 order by n.id`;
  return (await db.admin(sql, [receipt, who])).map((n) => String(n.kind));
};
