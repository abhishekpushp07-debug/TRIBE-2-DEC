// The nightly end of what is kept for a time only: the words of reported comments after 180 days (0032), inbox entries
// after 90 (0033).
import type { Work } from "./counts";

const OLD = "delete from app.inbox where created_at < now() - interval '90 days'";
const EXPIRED = "delete from app.kept_comments where kept_until < now()";

/** Returns the rows it erased. */
export async function sweepSocial(work: Work): Promise<number> {
  const kept = await work((c) => c.query(EXPIRED));
  const entries = await work((c) => c.query(OLD));
  return (kept.rowCount ?? 0) + (entries.rowCount ?? 0);
}
