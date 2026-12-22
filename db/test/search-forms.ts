// What no list of words may show, in as many forms as a test asks for: blocked words in disguise, and what is somebody's own.
import { tidied } from "@tribe/validators";
import type { Stage } from "./drama.ts";
import { times } from "./feed-world.ts";
import { mixed, word } from "./search-titles.ts";

/** Words of the platform's list (0032) as people type them, in Roman letters and in Hindi. */
const BLOCKED =
  "kutta kutiya kameena harami haramkhor haramzada porn nude कुत्ता कुतिया कमीना हरामी हरामखोर हरामज़ादा".split(
    " ",
  );
const COMPANY = ["", "", "", "ek", "do", "teen"];
const DIGITS = new Map(Object.entries({ o: "0", i: "1", e: "3", a: "4", s: "5", t: "7" }));

/** One letter with its signs, as it is or changed: a capital or a digit, stretched, or set apart from the next. */
function changed(letter: string, dice: number): string {
  if (dice < 20) return DIGITS.get(letter) ?? letter.toUpperCase();
  if (dice < 35) return letter + (Array.from(letter).at(-1) ?? "").repeat(1 + (dice % 5));
  return dice < 50 ? `${letter} ` : letter;
}
function disguise(n: number): string {
  const dice = (k: number) => mixed(n * 41 + k) % 100;
  const letters = (BLOCKED[n % BLOCKED.length] ?? "").match(/\P{M}\p{M}*/gu) ?? [];
  const made = letters.map((letter, i) => changed(letter, dice(i))).join("");
  const beside = COMPANY[dice(30) % COMPANY.length] ?? "";
  return tidied(dice(31) < 50 ? `${beside} ${made}` : `${made} ${beside}`);
}
/** `count` different ones. */
export function disguised(count: number): string[] {
  const forms = new Set<string>();
  for (let n = 0; forms.size < count; n += 1) forms.add(disguise(n));
  return [...forms];
}

const FIRST = "ramesh suresh sunita priya amit neha ravi kavita anil meena".split(" ");
const LAST = "verma sharma gupta yadav khan iyer patel singh das nair".split(" ");
/** `count` different ones: full names, telephone numbers and mail addresses, and words that no title holds. */
export const strangers = (count: number): string[] =>
  times(count, (n) => {
    const [first, second] = [FIRST[n % 10] ?? "", FIRST[Math.floor(n / 10) % 10] ?? ""];
    const digits = String(9_000_000_000 + n * 7_654_321);
    const ways = [
      `${first} ${second} ${LAST[Math.floor(n / 100)] ?? ""}`,
      digits,
      `${digits.slice(0, 5)} ${digits.slice(5)}`,
      `${first}${n} gmail com`,
      word(5000 + n).roman,
    ];
    return ways[n % ways.length] ?? "";
  });

/** The key of each text (0043). */
export async function keysOf(s: Stage, texts: readonly string[]): Promise<string[]> {
  const sql =
    "select app.search_key(text) as word from unnest($1::text[]) with ordinality as t (text, n) order by n";
  return (await s.asWorker(sql, [texts])).map(({ word: key }) => key ?? "");
}
/** Those of the texts that a list of words may show, as far as the words themselves tell. */
export async function allowed(s: Stage, texts: readonly string[]): Promise<string[]> {
  const { Judge } = await import("../../apps/worker/dist/src/feed/search-popular.js");
  const { inWorker } = await import("../../apps/worker/dist/src/feed/tx.js");
  const desk = { pool: s.worker, worker: "test-worker" };
  const [judge, keys] = [await inWorker(desk, (c) => Judge.open(c)), await keysOf(s, texts)];
  const typed = { today: 1, yesterday: 0 };
  return texts.filter((text, n) => judge.allows({ ...typed, text, word: keys[n] ?? "" }));
}
