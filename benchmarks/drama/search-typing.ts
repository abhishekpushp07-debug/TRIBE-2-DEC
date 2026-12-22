// People who type titles letter by letter into the search box, and the edge between them and the API (VD-416.08). The titles
// are made up, popular ones are typed far more often (a title half as popular half as often), half of them in Hindi.
import { LANGUAGES } from "../../packages/validators/dist/index.js";
import { times } from "../../db/test/feed-world.ts";
import { inHindi, inRoman, mixed, titleOf } from "../../db/test/search-titles.ts";
import { WORDS } from "./search-fill.ts";

/** What person number `n` types: a title, popular ones far more often, in one script, for one language. */
export function text(n: number): { language: string; letters: string[] } {
  const place = Math.floor(5_000 ** (mixed(n) / 2 ** 32));
  const words = titleOf(mixed(place) % 1_000_000, WORDS);
  const language = n % 2 === 0 ? "hi" : (LANGUAGES[mixed(n + 7) % LANGUAGES.length] ?? "hi");
  return { language, letters: Array.from(n % 3 === 0 ? inHindi(words) : inRoman(words)) };
}
export const path = (q: string, language: string): string =>
  `/api/v1/public/suggest?${new URLSearchParams({ q, language }).toString()}`;
/** An edge that keeps an answer 30 seconds and asks once for all who wait for the same one. */
class Edge {
  private readonly kept = new Map<string, number>();
  calls = 0;
  misses = 0;
  /** Whether the edge has it; if not, it is on its way from now on. */
  has(at: string): boolean {
    const now = performance.now();
    this.calls += 1;
    if ((this.kept.get(at) ?? 0) > now) return true;
    this.kept.set(at, now + 30_000);
    this.misses += 1;
    return false;
  }
}

interface Typing {
  calls: number;
  to_the_api: number;
  share: string;
  failed: number;
}
/** `keys` keys a second for `seconds`: each person types one every 250 ms, up to 12 letters, and is followed by the next. */
export async function typing(
  keys: number,
  seconds: number,
  get: (at: string) => Promise<boolean>,
): Promise<Typing> {
  const edge = new Edge();
  const asked: Promise<boolean>[] = [];
  const people = times(Math.ceil(keys / 4), (n) => ({ n, typed: mixed(n) % 6, ...text(n) }));
  let next = people.length;
  const press = (person: { typed: number; letters: string[]; language: string }) => {
    person.typed += 1;
    const at = path(person.letters.slice(0, person.typed).join(""), person.language);
    if (!edge.has(at)) asked.push(get(at));
  };
  const end = performance.now() + seconds * 1000;
  while (performance.now() < end) {
    for (const [i, person] of people.entries())
      if (person.typed < Math.min(person.letters.length, 12)) press(person);
      else {
        people[i] = { n: next, typed: 0, ...text(next) };
        next += 1;
      }
    await new Promise((done) => setTimeout(done, 250));
  }
  const answers = await Promise.all(asked);
  return {
    calls: edge.calls,
    to_the_api: edge.misses,
    share: `${((100 * edge.misses) / edge.calls).toFixed(2)} %`,
    failed: answers.filter((isGood) => !isGood).length,
  };
}
