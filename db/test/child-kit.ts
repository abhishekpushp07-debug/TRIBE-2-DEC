// What the tests of the child safety lane share: a confirmed stand-in, an opened data file, and a search over a whole database.
import { execFileSync, type StdioOptions } from "node:child_process";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import type { Drama, Lab, Row, Staff } from "./safety-kit.ts";

export const CLAIM = "select app.case_claim($1, $2) as version";
export const DECIDE = "select app.case_decide($1, $2, $3, false) as version";
export const caseOf = async (db: Lab, id: unknown): Promise<Row> =>
  (await db.admin("select * from app.cases where id = $1", [id]))[0] ?? {};
/** One person takes a case and decides it. */
export async function decide(
  db: Lab,
  staff: Pick<Staff, "id">,
  told: { id: unknown; decision: string },
): Promise<Row> {
  const [taken] = await db.as(staff.id, CLAIM, [told.id, (await caseOf(db, told.id)).version]);
  await db.as(staff.id, DECIDE, [told.id, taken?.version, told.decision]);
  return caseOf(db, told.id);
}
/** A drama whose child safety report a person of the lane confirmed. */
export async function confirmed(
  db: Lab,
  drama?: Drama,
): Promise<{ d: Drama; keeper: Staff; found: Row }> {
  const d = drama ?? (await db.drama());
  const keeper = await db.staff("child_safety");
  const { id } = await db.report(d.id, "child_safety");
  return { d, keeper, found: await decide(db, keeper, { id, decision: "remove" }) };
}
/** The owner appeals, and a second person finds nothing wrong. */
export async function cleared(db: Lab, owner: string, role = "child_safety"): Promise<void> {
  const [n] = await db.as(owner, "select id from app.notices where kind = 'removed' order by id");
  const [a] = await db.as(owner, "select app.appeal($1, 'it is not so') as id", [n?.id]);
  const second = await db.staff(role);
  await db.as(second.id, "select app.appeal_decide($1, 'overturned')", [a?.id]);
}
/** The words of every file in a data file. */
export function opened(zip: Buffer): string {
  const parts: string[] = [];
  for (let at = zip.indexOf("PK\x03\x04"); at >= 0; at = zip.indexOf("PK\x03\x04", at + 4)) {
    const size = zip.readUInt32LE(at + 18);
    const start = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
    parts.push(inflateRawSync(zip.subarray(start, start + size)).toString("utf8"));
  }
  return parts.join("\n");
}
/** Every row of every table, as a backup holds them. */
export function backup(url: string): string {
  const script = join(import.meta.dirname, "../../scripts/pg-local.sh");
  const name = new URL(url).pathname.slice(1);
  const args = [script, "pg_dump", "-a", "--inserts", "-d", name];
  const quiet: StdioOptions = ["ignore", "pipe", "ignore"]; // it warns of tables that point at each other
  return execFileSync("bash", args, { encoding: "utf8", maxBuffer: 2 ** 28, stdio: quiet });
}
/** The words of a person's own data file, asked for and made as the app does it. */
export async function dataFile(
  db: Lab,
  id: string,
  round: () => Promise<unknown>,
): Promise<string> {
  await db.as(id, "select app.export_ask()");
  await round();
  const [r] = await db.admin(
    "select file from app.exports where account_id = $1 order by asked_at desc",
    [id],
  );
  if (!Buffer.isBuffer(r?.file)) throw new Error("no data file was made");
  return opened(r.file);
}
export { rowsOf } from "./safety-kit.ts";
export { TEST_KEY } from "./safety-api.ts";
export { shift } from "./safety-worker.ts";
