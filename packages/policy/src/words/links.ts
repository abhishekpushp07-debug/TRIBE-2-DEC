// VD-516.05: what a comment may never carry to others: an outside link or a phone number, however it is written.
import { alike, tidy } from "./letters.ts";

// Digits of every script stand in tens, from zero to nine.
const DIGIT = /\p{Nd}/u;
function ascii(digit: string): string {
  const code = digit.codePointAt(0) ?? 0;
  let zero = code;
  while (DIGIT.test(String.fromCodePoint(zero - 1))) zero -= 1;
  return String((code - zero) % 10);
}

const END = "(?![\\p{L}\\p{M}\\p{N}])";
const START = "(?<![\\p{L}\\p{M}\\p{N}])";
// Endings that are no words of their own, so any sign in the dot's place gives them away.
const BARE = "c[o0]m+|net|org|xyz";
// After one of these even a written "dot" is a dot. "in", "me" and the like need the sign itself.
const SURE = `${BARE}|info|biz|io|co|कॉम|कोम|भारत`;
const ENDINGS = `${SURE}|site|website|shop|club|store|online|live|app|link|top|tech|pro|fun|icu|mobi|stream|movies|tv|ly|gl|gg|cc|me|in|uk|win|bet|ru|vip|click|dev|ai`;
const WORD_DOT = "d[o0]t|डॉट";
// A dot may be a sign of another script, stand in brackets, be written out, or be glued to both words.
const DOT = new RegExp(
  `\\s*(?:[[({<]\\s*(?:\\.|${WORD_DOT})\\s*[\\])}>]|。)\\s*|\\s+(?:${WORD_DOT})\\s+(?=(?:${SURE})${END})` +
    `|(?<=[\\p{L}\\p{N}])(?:${WORD_DOT}|[·•∙⋅*_,;]+)(?=(?:${BARE})${END})`,
  "gu",
);
const LINK = new RegExp(
  [
    "h(?:tt|xx|\\*\\*)ps?\\s*:",
    `${START}www${END}`,
    // Any ending counts when a path follows; "to" and other words count only so.
    "[\\p{L}\\p{N}-]\\.\\p{L}{2,24}/",
    `\\s\\.\\s*(?:${ENDINGS})\\s*/`,
    `[\\p{L}\\p{N}-]\\s*\\.(?:${ENDINGS})${END}`,
    `\\.(?:${BARE})${END}`,
    `\\s\\.\\s*(?:${BARE})${END}`,
    `\\.\\s+com${END}`,
    // "movieshub com", and not "a rom com".
    `[\\p{L}\\p{N}-]{4}\\s+com${END}`,
  ].join("|"),
  "u",
);
/** "c l i p s . c o m" with its letters together. */
const SPACED = /(?<!\S)\S(?:\s+\S(?!\S))+/gu;
const together = (text: string) => text.replace(SPACED, (run) => ` ${run.replace(/\s/gu, "")} `);

// A mobile number of India, with or without its prefix, or any number with a plus; whatever signs stand between the digits.
// Ten digits alone are no number: scores, times and lists of episodes or years have as many.
const GAP = "[^\\p{L}\\d]*";
const NUMBER = new RegExp(
  `(?<!\\d)(?:91|0)?${GAP}[6-9](?:${GAP}\\d){9}(?!\\d)|\\+(?:${GAP}\\d){10,15}`,
  "u",
);
const ZERO = /(?<=\d)o|o(?=\d)/gu;

/** A link to a short page of our own, and nothing around it that makes another address of it. */
function own(base: string): RegExp | null {
  const host = /^https:\/\/([a-z0-9.-]+)$/u.exec(base)?.[1];
  if (host === undefined) return null;
  const page = `${host.replaceAll(".", "\\.")}/s/[0-9a-hjkmnp-tv-z]{10}(?:\\?t=\\d{1,5})?`;
  return new RegExp(
    `(?<![\\p{L}\\p{N}.@:/_-])(?:https://)?${page}(?![\\p{L}\\p{N}@:/?_-]|\\.[\\p{L}\\p{N}])`,
    "gu",
  );
}

/** `base` is the address of our own short pages; a link to one of them is no outside link. */
export function signOf(text: string, base = ""): "LINK" | "NUMBER" | null {
  const ours = own(base);
  const read = alike(ours === null ? tidy(text) : tidy(text).replace(ours, " "))
    .replace(/\p{Nd}/gu, ascii)
    .replace(DOT, ".");
  if (LINK.test(read) || LINK.test(together(read))) return "LINK";
  return NUMBER.test(read.replace(ZERO, "0")) ? "NUMBER" : null;
}
