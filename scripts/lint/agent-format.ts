// P001-A.LINT 1a (D-200 choices 6, 17): ESLint's formatter for agents, one line per problem with its fix where the
// rule's own message lacks one. No fix text suggests a lookup table.
import { relative } from "node:path";
import type { ESLint, Linter } from "eslint";

const ANY = "the value is any: give it a type at its source, or parse it at the boundary.";
const FIX: Record<string, string> = {
  complexity:
    "cut branches: an exhaustive switch over a union, or an early return. Do not move branches into new helper layers.",
  "max-depth": "return early or invert the condition; delete the inner branch if no test needs it.",
  "max-lines-per-function":
    "delete code paths no test needs; extract a step only if it has a name a reader would search for.",
  "max-lines":
    "cut features and branches (D16 simplify pass); do not split the file into more layers.",
  "@typescript-eslint/max-params":
    "drop parameters every caller sets the same way, or pass one object with named fields.",
  "max-nested-callbacks": "use await instead of nested callbacks, or name the inner callback.",
  "sonarjs/expression-complexity": "name the parts of the condition, or return early.",
  "import-x/max-dependencies":
    "this module does too much: cut a feature, or move one job to its owner.",
  "import-x/no-default-export":
    "use `export function name()` or `export const name`, import it by name.",
  "no-nested-ternary": "an exhaustive switch over a union, or an if with early returns.",
  "no-await-in-loop": "Promise.all, or one query for all the rows (D-194).",
  "@typescript-eslint/switch-exhaustiveness-check":
    "add a case for every member of the union and remove the default, so a new member fails the build.",
  "@typescript-eslint/no-unnecessary-condition":
    "the type says this cannot happen: delete the check, or fix the type.",
  "@typescript-eslint/strict-boolean-expressions":
    "compare explicitly (=== undefined, === null, === 0, === '') instead of relying on truthiness.",
  "@typescript-eslint/no-unsafe-member-access": ANY,
  "@typescript-eslint/no-unsafe-assignment": ANY,
  "@typescript-eslint/no-unsafe-argument": ANY,
  "@typescript-eslint/no-unsafe-return": ANY,
  "@typescript-eslint/no-unsafe-call": ANY,
};
const INLINE =
  "change the code; an agreed exception is a files block in scripts/lint/eslint.config.mjs naming its D-NNN, with its register line.";

function line(file: string, m: Linter.LintMessage): string {
  const rule = m.ruleId ?? "eslint";
  const fix = FIX[rule] ?? (m.message.includes("noInlineConfig") ? INLINE : undefined);
  const at = `${file}:${String(m.line)}:${String(m.column)}`;
  return `${at} ${rule}: ${m.message}${fix === undefined ? "" : ` Fix: ${fix}`}`;
}

export default function format(results: ESLint.LintResult[]): string {
  return results
    .flatMap((r) => r.messages.map((m) => line(relative(process.cwd(), r.filePath), m)))
    .join("\n");
}
