// VD-516: the word filter, shared by comments, public names and search suggestions. `plain` is the normal form a text is
// judged in: one entry on a word list then catches its other spellings (case, accents, look-alike letters, stretched
// letters, letters set apart or behind stars, Hindi in any Indian script or in Roman letters). It is only ever compared,
// never shown.
import { fold, pairs, tidy } from "./letters.ts";

export { signOf } from "./links.ts";

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
const words = (text: string) => (text.match(WORD) ?? []).map(fold).join(" ");
// "kameeena" may be a stretched e or a long i, so both readings count.
const STRETCHED = /([eo])\1{2,}/gu;
const short = (text: string) => text.replace(STRETCHED, "$1");
/** One entry of a word list, or a word to look for, in normal form. */
export const normal = (text: string): string => words(short(tidy(text)));

// "!" is a letter only between two others, or it is a shout.
const SIGNS = pairs("@=a $=s €=e !=i");
const SPELLED = /[@$€]|(?<=[\p{L}\p{N}]\p{M}*)!(?=[\p{L}\p{N}])/gu;
const RUN = /(?<!\S)[\p{L}\p{N}]\p{M}*(?:\s+[\p{L}\p{N}]\p{M}*(?!\S))+/gu;
/** Without its signs, and with letters that stand alone put together. */
const joined = (text: string) =>
  text.replace(/[^\p{L}\p{M}\p{N}\s]/gu, "").replace(RUN, (run) => run.replace(/\s/gu, ""));
/** "ki11" may be an i or an l. */
const ones = (text: string) =>
  /\p{L}1|1\p{L}/u.test(text) ? [text, text.replaceAll("1", "l")] : [text];

// "k*mina", "k****a": the letters that are there and one star for each sign; the word list finds what fits (0144). A word
// between two stars is only a loud one.
const VEILED = /[\p{L}\p{M}\p{N}*#%_]+/gu;
const veiled = (text: string) =>
  (text.match(VEILED) ?? [])
    .map((word) => word.replace(/[#%_]/gu, "*"))
    .filter((word) => /\p{L}/u.test(word) && word.includes("*") && !/^\*.*\*$/u.test(word))
    .map((word) => word.replace(/[^*]+/gu, fold));

/** The words of a text in normal form, one space around each, once for each way to read it; "/" parts the readings. */
export function plain(text: string): string {
  const clean = tidy(text);
  const spelled = clean.replace(SPELLED, (sign) => SIGNS[sign] ?? sign);
  const readings = [spelled, joined(spelled), joined(clean)]
    .flatMap(ones)
    .flatMap((form) => [form, short(form)]);
  return ` ${[...new Set([...readings.map(words), ...veiled(clean)])].join(" / ")} `;
}
