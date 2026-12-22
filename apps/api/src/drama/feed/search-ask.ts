// VD-413, VD-414 (plan 07): what a typed text asks of the search rows, as steps from the closest match to the widest. The
// marks before a word are those of app.search_dramas (0043). A text reaches the database as a value, never as a query.
import { createHash } from "node:crypto";
import { type SearchQuery, filtersOf } from "@tribe/validators";
import { type KeyRule, keyRules } from "./search-key";

/** A word as PostgreSQL's text search reads it; `start` finds every word that begins so. */
const lexeme = (word: string, start = false): string =>
  `'${word.replaceAll("\\", "\\\\").replaceAll("'", "''")}'${start ? ":*" : ""}`;
function any(parts: readonly string[]): string {
  return `(${[...new Set(parts)].join(" | ")})`;
}
const all = (parts: readonly string[]): string => parts.join(" & ");
const inOne = (text: string): string => text.replaceAll(" ", "");

/** A typed word as it sounds, and under the words whose spelling does not say their sound. */
type Forms = readonly [sound: string, key: string];
interface Text {
  readonly plain: string;
  readonly whole: Forms;
  readonly words: readonly Forms[];
}
const WORDS = 8;
/** Small words count only when nothing else is typed. */
function telling(rule: KeyRule, words: readonly Forms[]): readonly Forms[] {
  const found = words.filter(([, key]) => !rule.small(key));
  return (found.length === 0 ? words : found).slice(0, WORDS);
}
function read(rule: KeyRule, text: string): Text {
  const forms = (sound: string): Forms => [sound, rule.mapped(sound)];
  const sound = rule.sound(text);
  const words = telling(rule, sound.split(" ").map(forms));
  return { plain: rule.plain(text), whole: forms(sound), words };
}

const anywhere = (forms: Forms, start = false): string =>
  any(forms.flatMap((word) => [lexeme(word, start), lexeme(`*${word}`, start)]));
const title = ({ plain }: Text): string => lexeme(`!${plain}`);
const sameSound = ({ whole }: Text): string =>
  any(whole.flatMap((form) => [lexeme(`=${form}`), lexeme(`+${inOne(form)}`)]));
const otherName = ({ whole }: Text): string => any(whole.map((form) => lexeme(`~${form}`)));
const begins = ({ whole }: Text): string => any(whole.map((form) => lexeme(`=${form}`, true)));
const inNames = ({ words }: Text): string =>
  all(words.map((forms) => any(forms.map((word) => lexeme(word)))));
const inText = ({ words }: Text): string => all(words.map((forms) => anywhere(forms)));
const lastBegun = ({ words }: Text): string =>
  all(words.map((forms, i) => anywhere(forms, i === words.length - 1)));
type Way = (text: Text) => string;
const NAMED: readonly Way[] = [title, sameSound];
const WHOLE: readonly Way[] = [...NAMED, otherName];
const WAYS: readonly Way[] = [...WHOLE, begins, inNames, inText, lastBegun];

export interface Asked {
  readonly steps: readonly string[];
  /** The first `whole` steps are met by a drama that has the text as its whole name. */
  readonly whole: number;
  /** For near words: the sound of the text, its words, and each word as it stands in a row. */
  readonly sound: string;
  readonly words: readonly string[];
  readonly each: readonly string[];
  /** For a word that may be a slip, the letters a correction is written in; none for the others. */
  readonly slips: readonly (string | null)[];
  /** The words as they were typed. */
  readonly typed: readonly string[];
  /** The number in "title ep 12"; the first `named` steps read it as a part of the title. */
  readonly episode: number;
  readonly named: number;
}
export const NOTHING: Asked = {
  steps: [],
  whole: 0,
  sound: "",
  words: [],
  each: [],
  slips: [],
  typed: [],
  episode: 0,
  named: 0,
};
/** Words shorter than this, and numbers, are taken as they are. */
const SHORT = 4;
function slip(word: string, typed: string): string | null {
  if (word.length < SHORT || /\d/u.test(word)) return null;
  return /[a-z]/u.test(typed) ? "[a-z]" : "[^a-z]";
}

/** One text under each rule; the ways to match it are the same under all of them. */
const stepsOf = (rules: readonly KeyRule[], text: string, ways: readonly Way[]): string[] => {
  const texts = rules.map((rule) => read(rule, text));
  return ways.map((way) => any(texts.map(way)));
};
/** Signs alone, or half a letter. */
const silent = (rules: readonly KeyRule[], text: string): boolean =>
  rules.some((rule) => rule.sound(text) === "");

function name(rules: readonly KeyRule[], text: string): Asked {
  const [rule] = rules;
  if (!rule || silent(rules, text)) return NOTHING;
  const { plain, whole, words } = read(rule, text);
  const sounds = words.map(([sound]) => sound);
  return {
    ...NOTHING,
    steps: stepsOf(rules, text, WAYS),
    whole: WHOLE.length,
    sound: whole[0],
    words: sounds,
    each: words.map((forms) => anywhere(forms)),
    slips: sounds.map((sound) => slip(sound, plain)),
    typed: plain.split(" "),
  };
}
/** The typed words with their corrections: `said` holds one for each of `words`, or null where it was right. */
export function corrected(
  { sound, words, typed }: Asked,
  said: readonly (string | null)[],
): string {
  const sounds = sound.split(" ");
  const now = [...(typed.length === sounds.length ? typed : sounds)];
  for (const [i, spelling] of said.entries())
    if (spelling !== null) now[sounds.indexOf(words[i] ?? "")] = spelling;
  return now.join(" ");
}

const EPISODE = /^(.+?) (?:ep|epi|episod|episode|bhag|part|kadi|एपिसोड|भाग|पार्ट|कडी) ?(\d{1,3})$/u;
function ask(rules: readonly KeyRule[], text: string): Asked {
  const [, base, number] = EPISODE.exec(rules[0]?.plain(text) ?? "") ?? [];
  if (base === undefined || silent(rules, base)) return name(rules, text);
  const asked = name(rules, base);
  const named = stepsOf(rules, text, NAMED);
  const steps = [...named, ...asked.steps];
  const whole = named.length + asked.whole;
  return { ...asked, steps, whole, episode: Number(number), named: named.length };
}

/** The ways to a channel; the first `named` of them name it: its handle, one it had, its name or the sound of it. */
interface Channel {
  readonly steps: readonly string[];
  readonly named: number;
}
function askChannel(rules: readonly KeyRule[], text: string): Channel {
  const handle = text.replace(/^@/u, "");
  const handles = /^\w{3,30}$/u.test(handle) ? [lexeme(`@${handle}`), lexeme(`~@${handle}`)] : [];
  if (text.startsWith("@") || silent(rules, text)) return { steps: handles, named: handles.length };
  const steps = [...handles, ...stepsOf(rules, text, [...NAMED, begins, inNames])];
  return { steps, named: handles.length + NAMED.length };
}

/** Channels stand above the first page, and only when no filter is on: a channel has no language or genre. */
function withChannels({ kind, after, ...asked }: SearchQuery): boolean {
  if (kind !== "all") return kind === "channels";
  return after === undefined && filtersOf(asked).length === 0;
}
function dramasOf(asked: SearchQuery, rules: readonly KeyRule[]): Asked {
  const { q, kind, exact } = asked;
  if (kind === "channels" || q.startsWith("@")) return NOTHING;
  if (q === "") return filtersOf(asked).length === 0 ? NOTHING : { ...NOTHING, steps: [""] };
  const dramas = ask(rules, q);
  return exact ? { ...dramas, slips: [] } : dramas;
}
export interface Asks {
  readonly dramas: Asked;
  readonly channels: Channel;
}
/** The text in steps, or with no text one empty step: every drama the filters leave. */
export async function asks(asked: SearchQuery): Promise<Asks> {
  const rules = await keyRules();
  const named = asked.q !== "" && withChannels(asked);
  return {
    dramas: dramasOf(asked, rules),
    channels: named ? askChannel(rules, asked.q) : { steps: [], named: 0 },
  };
}

/** The steps of a whole name, for a UA16 drama that a first page only tells of. */
export const wholeName = ({ ua16, after }: SearchQuery, { steps, whole }: Asked): string[] =>
  ua16 || after !== undefined ? [] : steps.slice(0, whole);
/** Every member of a query that changes its answer, except the place in it. */
export const nameOf = ({ after: _, ...asked }: SearchQuery): string => JSON.stringify(asked);
/** A page's mark begins with the sign of its search, so another search refuses it. */
export const signOf = (asked: SearchQuery): string =>
  createHash("sha256").update(nameOf(asked)).digest("base64url").slice(0, 8);
