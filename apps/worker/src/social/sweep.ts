// The nightly end of what is kept for a time only: the words of reported comments after 180 days (0032), inbox entries
// after 90 (0033), who shared after two days, and the day's shares per network (0034).
import type { Work } from "./counts";

const OLD = "delete from app.inbox where created_at < now() - interval '90 days'";
const TODAY = "(now() at time zone 'Asia/Kolkata')::date";
const SHARERS = `update app.shares set viewer_id = null where viewer_id is not null and day < ${TODAY} - 1`;
const SOURCES = `delete from app.share_sources where day < ${TODAY}`;
const EXPIRED = "delete from app.kept_comments where kept_until < now()";

/** Returns the rows it erased or made nameless. */
export function sweepSocial(work: Work): Promise<number> {
  return work(async (c) => {
    let rows = 0;
    for (const sql of [EXPIRED, OLD, SHARERS, SOURCES]) rows += (await c.query(sql)).rowCount ?? 0;
    return rows;
  });
}
