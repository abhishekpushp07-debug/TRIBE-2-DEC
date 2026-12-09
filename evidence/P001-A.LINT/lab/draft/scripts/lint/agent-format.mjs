// @ts-check
// ESLint formatter for agents: one line per problem, the fix where the rule's own message lacks it, then the docs link.
const ANY = "The value is any: give it a type at its source (parse it at the boundary, or a JSDoc @param/@returns).";
/** @type {Record<string, string>} */
const FIX = {
  complexity: "Cut branches: an exhaustive switch over a union, a lookup table or an early return. Do not move branches into new helper layers.",
  "sonarjs/cognitive-complexity": "Flatten: early returns instead of nested ifs; delete branches no test needs.",
  "max-depth": "Return early or invert the condition; delete the inner branch if no test needs it.",
  "max-lines-per-function": "Delete code paths no test needs; extract a step only if it has a name a reader would search for.",
  "max-lines": "Cut features and branches (D16 simplify pass); do not split the file into more layers.",
  "max-statements": "Delete statements no test needs; join steps that do one thing.",
  "@typescript-eslint/max-params": "Drop parameters every caller sets the same way, or pass one object with named fields.",
  "max-nested-callbacks": "Use await instead of nested callbacks, or name the inner callback.",
  "import-x/max-dependencies": "This module does too much: cut a feature, or move one job to the module that owns it.",
  "import-x/no-default-export": "Use `export function name()` or `export const name`, and import it by name.",
  "import-x/no-cycle": "Move the shared part into the module both sides import, so imports point one way.",
  "no-nested-ternary": "Use an if/else with early returns, or a lookup table.",
  "@typescript-eslint/switch-exhaustiveness-check": "Add a case for every member of the union and remove the default, so a new member fails the build.",
  "@typescript-eslint/no-unnecessary-condition": "The type says this cannot happen: delete the check, or fix the type if it can.",
  "@typescript-eslint/consistent-type-assertions": "Do not cast: parse the value at the boundary or narrow it with a type guard.",
  "@typescript-eslint/strict-boolean-expressions": "Compare explicitly (=== undefined, === null, === 0, === '') instead of relying on truthiness.",
  "@typescript-eslint/no-unsafe-member-access": ANY,
  "@typescript-eslint/no-unsafe-assignment": ANY,
  "@typescript-eslint/no-unsafe-call": ANY,
  "@typescript-eslint/no-unsafe-argument": ANY,
  "@typescript-eslint/no-unsafe-return": ANY,
};
const INLINE = "Inline lint directives are off: change the code; an agreed exception is a files block in eslint.config.mjs that names its D-NNN entry.";

/**
 * @param {string} label
 * @param {string | undefined} text
 */
const extra = (label, text) => (text === undefined ? [] : [`  ${label}: ${text}`]);

/**
 * @param {import("eslint").ESLint.LintResult[]} results
 * @param {import("eslint").ESLint.LintResultData} context
 * @returns {string}
 */
export default function format(results, context) {
  return results.flatMap((r) => r.messages.flatMap((m) => {
    const rule = m.ruleId ?? "eslint";
    const fix = FIX[rule] ?? (m.message.includes("noInlineConfig") ? INLINE : undefined);
    return [`${r.filePath}:${m.line}:${m.column} ${rule}: ${m.message}`, ...extra("fix", fix), ...extra("docs", context.rulesMeta[rule]?.docs?.url)];
  })).join("\n");
}
