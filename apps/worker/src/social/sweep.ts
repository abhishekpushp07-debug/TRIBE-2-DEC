// The nightly end of what is kept for a time only: held comments that nobody looked at after 60 days (0144), the words of
// those and of reported ones 180 days later unless the law keeps them (0032), inbox entries after 90 (0033), what left my
// list in one go and never came back (0140), who shared after two days, and the day's shares per network (0034). Each kind
// goes in steps with a transaction of their own, so no day is too big for the time limit, and one kind that fails does not
// keep the others.
import type { Work } from "./counts";

const STEP = 10_000;
const TODAY = "(now() at time zone 'Asia/Kolkata')::date";
const step = (key: string, table: string, old: string) =>
  `where ${key} = any (array(select ${key} from app.${table} where ${old} limit ${STEP})) and ${old}`;
const gone = (table: string, old: string) => `delete from app.${table} ${step("ctid", table, old)}`;
const HELD_BY_LAW = `(select app.kept_by_law(c.account_id, c.drama_id, c.episode_id) from app.comments c
  where c.id = kept_comments.comment_id)`;
const KINDS = [
  `select app.drop_unseen(${STEP})`,
  gone("kept_comments", `kept_until < now() and ${HELD_BY_LAW} is not true`),
  gone("inbox", "created_at < now() - interval '90 days'"),
  gone("marks", "kind = 'cleared' and cleared_at < now() - interval '1 hour'"),
  `update app.shares set viewer_id = null ${step("link", "shares", `viewer_id is not null and day < ${TODAY} - 1`)}`,
  gone("share_sources", `day < ${TODAY}`),
];

async function erase(work: Work, sql: string, signal?: AbortSignal): Promise<number> {
  let [rows, last] = [0, STEP];
  while (last === STEP && signal?.aborted !== true) {
    last = await work(async (c) => (await c.query(sql)).rowCount ?? 0);
    rows += last;
  }
  return rows;
}

/** Returns the rows it erased or made nameless. A stop comes between two steps; the next night goes on. */
export async function sweepSocial(work: Work, signal?: AbortSignal): Promise<number> {
  let rows = 0;
  const failed: unknown[] = [];
  for (const sql of KINDS)
    try {
      rows += await erase(work, sql, signal);
    } catch (error) {
      failed.push(error);
    }
  if (failed.length > 0) throw failed[0];
  return rows;
}
