// The nightly end of what is kept for a time only: the words of reported comments after 180 days (0032).
import type { Work } from "./counts";

const EXPIRED = "delete from app.kept_comments where kept_until < now()";

/** Returns the rows it erased. */
export async function sweepSocial(work: Work): Promise<number> {
  const kept = await work((c) => c.query(EXPIRED));
  return kept.rowCount ?? 0;
}
