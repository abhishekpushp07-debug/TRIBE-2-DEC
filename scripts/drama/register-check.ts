// VD-102.01: the decision register holds the rulings of 22 December 2026 (D-236 to D-245 and plan/depth/rulings.md), and no
// line of either file says the opposite of one of them, an older decision or an amended one no more than a new one.
//   node scripts/drama/register-check.ts [root]     exit 1 names each line as file:line
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.argv[2] ?? join(import.meta.dirname, "..", "..");
const REGISTER = "plan/02-decision-register.md";
const RULINGS = "plan/depth/rulings.md";
const DECISIONS = [236, 245] as const;
const FIRST_SET = [1, 19] as const;

/** What nobody may write any more, and the rule it breaks. One sentence is read at a time. */
const OPPOSITES: readonly [RegExp, string][] = [
  [/\b(?:[0-4]|no|one|two|three|four) free episodes?\b/iu, "D-237: the first five are free"],
  [/\bMux\b[^.;]*\bdramas?\b|\bdramas?\b[^.;]*\bMux\b/iu, "D-238: our own stream for dramas"],
  [/\b(?:HEVC|H\.265|AV1)\b[^.;]*\bat launch\b/iu, "ruling 2: H.264 only at launch"],
  [/\b(?:[2-46-9]|two|three|four|six|seven) qualities\b/iu, "ruling 1: five qualities"],
  [/\bviews? counts? (?:after|at|from) (?!3 s\b)\d+ s\b/iu, "ruling 4: a view is 3 s"],
  [/\boffline cop(?:y|ies)\b[^.;]*\b(?!7 days\b)\d+ days\b/iu, "ruling 14: 7 days offline"],
  [/\bsessions? lives? (?!180 days\b)\d+ days\b/iu, "ruling 23: sessions live 180 days"],
];

const lines = (file: string): string[] => readFileSync(join(ROOT, file), "utf8").split("\n");
const against = (file: string): string[] =>
  lines(file).flatMap((line, i) =>
    OPPOSITES.filter(([pattern]) => pattern.test(line)).map(
      ([pattern, rule]) =>
        `${file}:${i + 1}: "${pattern.exec(line)?.[0] ?? ""}" is against ${rule}`,
    ),
  );
/** The numbers from `first` to `last` that no line of the file starts with. */
function missing(file: string, start: RegExp, [first, last]: readonly [number, number]): number[] {
  const there = new Set(lines(file).map((line) => Number(start.exec(line)?.[1])));
  const wanted = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return wanted.filter((number) => !there.has(number));
}

const problems = [
  ...missing(REGISTER, /^## D-(\d+) /u, DECISIONS).map((id) => `${REGISTER}: D-${id} is missing`),
  ...missing(RULINGS, /^(\d+)\. /u, FIRST_SET).map((id) => `${RULINGS}: ruling ${id} is missing`),
  ...against(REGISTER),
  ...against(RULINGS),
];
console.log([...problems, `register-check: ${problems.length} problems`].join("\n"));
process.exitCode = problems.length > 0 ? 1 : 0;
