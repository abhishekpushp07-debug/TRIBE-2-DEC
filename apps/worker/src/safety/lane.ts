// VD-715.04: a minor and something sexual in one thing, in its words, its pictures or both, goes to the child safety lane. The media
// line asks with what it saw in a file, the round of ten seconds (sweeps) with the words that changed.
import type { PoolClient } from "pg";
import { plain } from "@tribe/policy";

export interface Marks {
  minor: boolean;
  sexual: boolean;
}
const WORDS = `select concat_ws(E'\\n', d.title, d.synopsis, (select string_agg(e.title, E'\\n') from app.episodes e where e.drama_id = d.id)) as words
  from app.dramas d where d.id = $1`;
const MARKS = `select coalesce(bool_or(category = 'child'), false) as minor, coalesce(bool_or(category = 'sexual'), false) as sexual
  from app.words where owner_id is null and position(' ' || word || ' ' in $1) > 0`;
const DOUBTED = `select exists (select from app.safety_verdicts v join app.media_assets m on m.id = v.asset_id
  where m.drama_id = $1 and v.staff_id is null and v.worst >= 0.2) as sexual`; // CLEAN of the judge

/** What the title, the synopsis and the episodes' names of a drama speak of. */
export async function wordMarks(c: PoolClient, drama: string): Promise<Marks> {
  const text = (await c.query<{ words: string }>(WORDS, [drama])).rows[0]?.words ?? "";
  const { rows } = await c.query<Marks>(MARKS, [plain(text)]);
  return rows[0] ?? { minor: false, sexual: false };
}
/** Whether the judge doubted a picture of this drama that no person has looked at since. */
async function doubted(c: PoolClient, drama: string): Promise<boolean> {
  return (await c.query<Pick<Marks, "sexual">>(DOUBTED, [drama])).rows[0]?.sexual === true;
}

/** Hides one thing and opens its case, unless that is so already. */
export async function openLane(c: PoolClient, kind: string, id: string): Promise<void> {
  await c.query("select app.child_lane($1, $2)", [kind, id]);
}
/** The same for a drama whose words changed, if they speak of a child and something sexual is beside it. */
export async function readWords(c: PoolClient, drama: string): Promise<void> {
  const { minor, sexual } = await wordMarks(c, drama);
  if (minor && (sexual || (await doubted(c, drama)))) await openLane(c, "drama", drama);
}
