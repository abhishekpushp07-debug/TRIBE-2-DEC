// VD-102.03: payments are closed, so no text a viewer can read says that something can be bought. A text can stand anywhere, so
// this reads all own code of the app, the API, the worker, the packages, the contract and the web page, without its comments.
// In a migration a text for a reader has its Hindi beside it; every other string there is a value. Plans, tests, test data and
// the old apps do not count.
//   node scripts/drama/words-check.ts [root]     exit 1 names each line; exit 2: one of the places held nothing to read
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.argv[2] ?? join(import.meta.dirname, "..", "..");
const PLACES = [
  "apps/android/app/src/main/res/values/*.xml",
  "apps/android/app/src/main/res/values-hi/*.xml",
  "apps/android/app/src/main/kotlin/**/*.kt",
  "apps/*/src/**/*.ts",
  "packages/*/src/**/*.ts",
  "packages/contracts/openapi.json",
  "apps/web/public/**/*.html",
  "db/migrations/*.sql",
];
const TEST_DATA = /\.test\.ts$|^packages\/fixtures\//u;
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
const FORBIDDEN = new RegExp(`(?<!${LETTER})(?:${WORDS.join("|")})(?!${LETTER})|₹`, "iu");

/** A string, which stays, or a comment in the one group. */
const PART =
  /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|(\/\*[^]*?\*\/|\/\/.*|<!--[^]*?-->)/gu;
const blank = (text: string): string => text.replaceAll(/[^\n]/gu, "");
/** A file in which everything that no reader can see is blank, and every line is where it was. */
function visible(file: string): string {
  const all = readFileSync(join(ROOT, file), "utf8");
  if (!file.endsWith(".sql"))
    return all.replaceAll(PART, (part, comment?: string) =>
      comment === undefined ? part : blank(part),
    );
  return all.replaceAll(/'[^']*'|[^']+/gu, (part) =>
    /^'.*[\u0900-\u097F]/su.test(part) ? part : blank(part),
  );
}
// A nukta changes no word for the reader: ख़रीदें is खरीदें.
const plain = (text: string): string => text.normalize("NFD").replaceAll("\u093C", "");

const judge = (file: string): string[] =>
  visible(file)
    .split("\n")
    .flatMap((line, i) =>
      FORBIDDEN.test(plain(line)) ? [`${file}:${i + 1}: ${line.trim().slice(0, 160)}`] : [],
    );

const files = PLACES.flatMap((place) => {
  const here = globSync(place, { cwd: ROOT }).filter((file) => !TEST_DATA.test(file));
  if (here.length > 0) return here.sort();
  console.error(`words-check: nothing to read in ${place}`);
  process.exit(2);
});
const found = files.flatMap(judge);
const sum = `${WORDS.length} words, ${files.length} files, ${found.length} found`;
console.log([...found, `words-check: ${sum}`].join("\n"));
process.exitCode = found.length > 0 ? 1 : 0;
