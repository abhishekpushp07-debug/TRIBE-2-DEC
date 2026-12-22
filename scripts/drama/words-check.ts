// VD-102.03: payments are closed, so no text a viewer can read says that something can be bought. It reads the app's strings,
// the texts of the API, the examples and the public answers of the contract, and the web page. Plans and tests do not count.
//   node scripts/drama/words-check.ts [root]     exit 1 names each text; exit 2: a source held no text
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.argv[2] ?? join(import.meta.dirname, "..", "..");
// English, Hindi in Latin letters, Hindi. Each stands alone or begins the word, as written here.
const WORDS = [
  "buy(?:s|ing)?",
  "purchas(?:e[sd]?|ing)",
  "pric(?:e[sd]?|ing)",
  "pay(?:s|ing)?",
  "paid",
  "payments?",
  "subscri(?:be[sd]?|ptions?)",
  "premium",
  "checkout",
  "rupees?",
  "₹",
  "rs|inr",
  "kh?ar(?:i|ee)d\\p{L}*",
  "k(?:i|ee)mat",
  "daam",
  "pais[ae]",
  "bhugtan",
  "rupa?y\\p{L}+",
  "खरीद.*?",
  "कीमत.*?",
  "भुगतान",
  "दाम",
  "रुप[यए].*?",
  "पैस[ेाो].*?",
];
const LETTER = "[\\p{L}\\p{M}]";
const FORBIDDEN = WORDS.map((word) =>
  word === "₹" ? /₹/u : new RegExp(`(?<!${LETTER})(?:${word})(?!${LETTER})`, "iu"),
);

interface Text {
  readonly file: string;
  readonly line: number;
  readonly text: string;
}
/** The first group of every match, with its line. */
const matches = (file: string, pattern: RegExp): Text[] => {
  const all = readFileSync(join(ROOT, file), "utf8");
  return [...all.matchAll(pattern)].map((hit) => ({
    file,
    line: all.slice(0, hit.index).split("\n").length,
    text: hit[1] ?? "",
  }));
};
/** What stands between two tags. */
const markup = (file: string): Text[] => matches(file, />([^<>]*[\p{L}₹][^<>]*)</gu);
const titles = (file: string): Text[] =>
  matches(file, /\b(?:title|text|body|label):\s*["'`](.+?)["'`]\s*[,;})]/gu);

const EXAMPLE = /^examples?$|^\/api\/v1\/public\//u;
/** Every example of the contract, and every word of its public answers: member names and values. */
function shown(node: unknown, inside = false): string[] {
  if (typeof node === "string") return inside ? [node] : [];
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => {
    const here = inside || EXAMPLE.test(key);
    return here ? [key.replaceAll("_", " "), ...shown(value, here)] : shown(value);
  });
}
function contract(file: string): Text[] {
  const all: unknown = JSON.parse(readFileSync(join(ROOT, file), "utf8"));
  return shown(all).map((text) => ({ file, line: 1, text }));
}

const SOURCES: readonly [string, (file: string) => Text[]][] = [
  ["apps/android/app/src/main/res/values*/*.xml", markup],
  ["packages/policy/src/index.ts", titles],
  ["apps/web/public/**/*.html", markup],
  ["packages/contracts/openapi.json", contract],
];
// Themes have no text and the contract no example yet; every other file has texts, or this check has gone blind.
const read = SOURCES.flatMap(([pattern, texts]) =>
  globSync(pattern, { cwd: ROOT })
    .sort()
    .map((file) => ({ file, texts: texts(file) })),
);
const blind = read.find(
  ({ file, texts }) => texts.length === 0 && !/(?:themes\.xml|\.json)$/u.test(file),
);
if (blind !== undefined) {
  console.error(`words-check: no text in ${blind.file}`);
  process.exit(2);
}
const texts = read.flatMap((one) => one.texts);
// A nukta changes no word for the reader: ख़रीदें is खरीदें.
const plain = (text: string): string => text.normalize("NFD").replaceAll("\u093C", "");
const found = texts.filter(({ text }) => FORBIDDEN.some((word) => word.test(plain(text))));
for (const { file, line, text } of found) console.log(`${file}:${line}: "${text}"`);
console.log(`words-check: ${WORDS.length} words, ${texts.length} texts, ${found.length} found`);
process.exitCode = found.length > 0 ? 1 : 0;
