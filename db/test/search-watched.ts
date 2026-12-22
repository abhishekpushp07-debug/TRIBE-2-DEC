// 10,000 dramas in three languages with known numbers of viewers, for the suggestion tests.
import assert from "node:assert/strict";
import { type KeyRule, readRules } from "../../apps/api/dist/src/drama/feed/search-key.js";
import type { Stage } from "./drama.ts";
import { times } from "./feed-world.ts";
import { inHindi, inRoman, mixed, titleOf } from "./search-titles.ts";
import { release } from "./search-world.ts";

const DRAMAS = 10_000;
const LANGUAGES = ["hi", "en", "ta"];
const wordsOf = (n: number): number[] => titleOf(n, 20_000);

export interface Watched {
  id: string;
  title: string;
  language: string;
  viewers: number;
  /** Its title as people type it in each script: short vowels in Roman letters, kahani and not kaahaanee. */
  hindi: string;
  roman: string;
  /** The title by its sound and by its key. */
  forms: [string, string];
}
export interface Catalogue {
  rule: KeyRule;
  dramas: readonly Watched[];
  /** The most watched first. */
  best: readonly Watched[];
  /** `count` of the first `among` in that order. */
  some: (count: number, among: number) => Watched[];
}
export async function watchedCatalogue(s: Stage): Promise<Catalogue> {
  const [rule] = await readRules(s.api);
  assert.ok(rule);
  const planned = times(DRAMAS, (n) => {
    const title = n % 3 === 0 ? inHindi(wordsOf(n)) : inRoman(wordsOf(n));
    const forms: [string, string] = [rule.sound(title), rule.key(title)];
    // One in ten has no viewers.
    const viewers = n % 10 === 0 ? 0 : 1 + (mixed(n + 9e6) % 1_000_000);
    const roman = inRoman(wordsOf(n)).replaceAll("aa", "a").replaceAll("ee", "i");
    return {
      title,
      hindi: inHindi(wordsOf(n)),
      roman: roman.replaceAll("oo", "u"),
      language: LANGUAGES[n % 7 === 0 ? 2 : n % 2] ?? "",
      viewers,
      forms,
    };
  });
  const ids = await release(s, planned);
  const dramas = planned.map((one, n) => ({ id: ids[n] ?? "", ...one }));
  await s.seed(
    "update app.search_dramas s set watched = x.watched from unnest($1::uuid[], $2::bigint[]) x (id, watched) where s.drama_id = x.id",
    [ids, dramas.map((one) => one.viewers)],
  );
  const more = (a: Watched, b: Watched) =>
    a.viewers === b.viewers ? Number(a.id > b.id) - 0.5 : b.viewers - a.viewers;
  const best = dramas.toSorted(more);
  const some = (count: number, among: number) =>
    times(count, (n) => mixed(n) % among).flatMap((place) => best.slice(place, place + 1));
  return { rule, dramas, best, some };
}
