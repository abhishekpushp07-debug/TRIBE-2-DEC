// VD-112 (plan 07): what a public answer about drama `d` says of its free and locked episodes.
import { type Wall, wallOf } from "@tribe/validators";
import { int, object, str } from "./catalogue/operation";

/** How many episodes the creator of drama d gives, and how many it has or plans; null when that is none yet. */
export const WALL = `json_build_object('free', d.free_episodes, 'of', greatest(d.planned_episodes, (select max(o.number)
  from app.episodes o where o.drama_id = d.id and o.state = 'published' and not o.held)))`;
export interface Counts {
  free: number;
  of: number | null;
}
export const wall = ({ free, of }: Counts): Wall => wallOf(free, of ?? 0);

export const Words = object({ en: str, hi: str });
export const WallMember = {
  ...object({ free: int, of: int, words: Words }),
  description: `Episodes 1 to "free" of "of" are free, the rest is locked; the same number twice: all are free. "words" is the
sentence for it, to be shown as it is`,
};
