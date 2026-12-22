// VD-223. What the word check reads of one text: its normal form, its spelling, an address or a number in it, and the languages
// it is written in. The database holds the lists and decides (0162).
import { plain, typed } from "./api.ts";
import { type Contact, contactOf } from "./contact.ts";

export interface Reading {
  plain: string;
  /** The words exactly as they were spelled, for those whose normal form is also a harmless word (चूत, छूट). */
  typed: string;
  sign: Contact | null;
  languages: string[];
}

/** Each script with the languages written in it. The first counts when the creator named none of them. */
const SCRIPTS: readonly [RegExp, readonly string[]][] = [
  [/\p{Script=Latin}/u, ["en"]],
  [/\p{Script=Devanagari}/u, ["hi", "mr", "bho"]],
  [/\p{Script=Bengali}/u, ["bn", "as"]],
  [/\p{Script=Gurmukhi}/u, ["pa"]],
  [/\p{Script=Gujarati}/u, ["gu"]],
  [/\p{Script=Oriya}/u, ["or"]],
  [/\p{Script=Tamil}/u, ["ta"]],
  [/\p{Script=Telugu}/u, ["te"]],
  [/\p{Script=Kannada}/u, ["kn"]],
  [/\p{Script=Malayalam}/u, ["ml"]],
  [/\p{Script=Arabic}/u, ["ur"]],
];
/** A letter of none of these. No list knows it, so a person reads the text. */
const FOREIGN = new RegExp(
  `(?!${SCRIPTS.map(([script]) => script.source).join("|")}|\\p{Script=Common})\\p{L}`,
  "u",
);

function languagesOf(text: string, named: string | null): string[] {
  const written = SCRIPTS.filter(([script]) => script.test(text)).map(
    ([, [first = "", ...more]]) => (named !== null && more.includes(named) ? named : first),
  );
  const all = [
    ...written,
    ...(named === null ? [] : [named]),
    ...(FOREIGN.test(text) ? ["xx"] : []),
  ];
  return [...new Set(all)];
}

const spelled = (form: string): string => (form.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(" ");
/** `language` is the drama's own; a name has none. */
export function readingOf(text: string, language: string | null = null): Reading {
  return {
    plain: plain(text),
    typed: ` ${[...new Set(typed(text).map(spelled))].join(" ")} `,
    sign: contactOf(text),
    languages: languagesOf(text, language),
  };
}
