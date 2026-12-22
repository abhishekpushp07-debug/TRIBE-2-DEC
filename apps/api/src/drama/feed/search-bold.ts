// VD-407.05, VD-414.09 (plan 07): what of a typed text stands in a found drama. No app can work that out by itself: a title is
// also found in another script, by its sound and after a slip.
import { type Asked, corrected } from "./search-ask";
import { type KeyRule, keyRules } from "./search-key";

/** A place in a text, counted in UTF-16 units as JavaScript and Kotlin do. */
interface Range {
  readonly from: number;
  readonly to: number;
}
interface Typed {
  /** The text is a whole name of the drama. */
  readonly whole: boolean;
  readonly title: readonly Range[];
  readonly other: readonly Range[];
}
interface Found {
  readonly step: number;
  readonly said: readonly (string | null)[] | null;
  readonly title: string;
  readonly title_other: { readonly name: string } | null;
}

/** Always a whole word: a cut inside one would tear joined letters apart. */
const WORD = /[\p{L}\p{M}\p{N}](?:[\p{L}\p{M}\p{N}'’]|\u200C|\u200D)*/gu;
/** Each word of a text as it sounds and as its key. */
const formsOf = (rule: KeyRule, text: string): string[][] =>
  rule
    .sound(text)
    .split(" ")
    .map((sound) => [sound, rule.mapped(sound)]);

/** Finds the typed words in a title: the same ones, those that begin with the last one, and all when only the spaces differ. */
function finder(rule: KeyRule, text: string): (title: string) => Range[] {
  const typed = formsOf(rule, text);
  const same = new Set(typed.flat());
  const last = typed.findLast(([, key = ""]) => !rule.small(key)) ?? typed.at(-1) ?? [];
  const joined = rule.key(text).replaceAll(" ", "");
  const isTyped = (form: string) => same.has(form) || last.some((start) => form.startsWith(start));
  return (title) => {
    const words = Array.from(title.matchAll(WORD), ({ 0: word, index: from }) => ({ word, from }));
    const whole = formsOf(rule, title);
    const forms =
      whole.length === words.length ? whole : words.map(({ word }) => formsOf(rule, word).flat());
    const all = rule.key(title).replaceAll(" ", "") === joined;
    return words
      .filter((_, i) => all || forms[i]?.some(isTyped) === true)
      .map(({ word, from }) => ({ from, to: from + word.length }));
  };
}

/** Null for a list that no text was typed for. */
export async function typedIn(asked: Asked): Promise<(found: Found) => Typed | null> {
  const [rule] = await keyRules();
  if (!rule || asked.typed.length === 0) return () => null;
  const asTyped = finder(rule, asked.typed.join(" "));
  return ({ step, said, title, title_other: other }) => {
    const find = said ? finder(rule, corrected(asked, said)) : asTyped;
    return {
      whole: step <= asked.whole,
      title: find(title),
      other: other ? find(other.name) : [],
    };
  };
}
