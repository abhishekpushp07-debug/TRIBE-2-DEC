// @ts-check
// Lint is the law (CLAUDE.md 1.2, D-NEW-LINT). ESLint 10.16.0. Every message names the fix; inline directives are off.
// An agreed exception is a `files` block below that names its D-NNN entry.
import { readFileSync } from "node:fs";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import sonarjs from "eslint-plugin-sonarjs";
import unicorn from "eslint-plugin-unicorn";
import importX, { createNodeResolver } from "eslint-plugin-import-x";
import globals from "globals";
import { local } from "./scripts/lint/local-plugin.mjs";

// Out of lint scope: the first build's files (D-179, reference only) and 12 own evidence files (decision pending).
// The list may only shrink: a pocket that adopts or fixes a file deletes its line.
const SKIP = readFileSync(new URL("scripts/lint/skip.txt", import.meta.url), "utf8").split("\n").filter(Boolean);
const EXT = [".ts", ".tsx", ".mts", ".js", ".mjs"];
const BLOCKED = "delete it and set the pocket's ledger status to `blocked` (D-177)";
/**
 * @param {string} prefix
 * @param {string[]} names
 */
const on = (prefix, names) => Object.fromEntries(names.map((n) => [`${prefix}/${n}`, "error"]));
/**
 * @param {string} selector
 * @param {string} message
 */
const ban = (selector, message) => ({ selector, message });
const FLAG_PAIR = ["TSInterfaceBody", "TSTypeLiteral"]
  .flatMap((n) => ["TSNullKeyword", "TSUndefinedKeyword"].map((k) =>
    `${n}:has(TSPropertySignature > TSTypeAnnotation > TSBooleanKeyword):has(TSPropertySignature > TSTypeAnnotation > TSUnionType > ${k})`))
  .join(", ");
const SKIP_TEST = [
  "CallExpression[callee.type='MemberExpression'][callee.object.name=/^(test|it|describe|suite)$/][callee.property.name=/^(skip|only|todo)$/]",
  "CallExpression[callee.name=/^(test|it|describe|suite)$/] > ObjectExpression > Property[key.name=/^(skip|only|todo)$/]",
  "CallExpression[callee.type='MemberExpression'][callee.object.name='t'][callee.property.name=/^(skip|todo)$/]",
].join(", ");
const CATCH_NULL = [
  "CatchClause > BlockStatement > ReturnStatement[argument.type='Literal'][argument.raw='null']",
  "CatchClause > BlockStatement > ReturnStatement[argument=null]",
  "CatchClause > BlockStatement > ReturnStatement > Identifier[name='undefined']",
].join(", ");

export default [
  { ignores: ["**/dist/**", "**/node_modules/**", ...SKIP] },
  { linterOptions: { noInlineConfig: true } },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: { globals: globals.node, parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    plugins: { sonarjs, unicorn, "import-x": importX, local },
    settings: { "import-x/extensions": EXT, "import-x/resolver-next": [createNodeResolver({ extensions: [...EXT, ".json", ".node"] })] },
    rules: {
      // Size. Default in brackets.
      complexity: ["error", { max: 8, variant: "modified" }], // [20, classic]
      "sonarjs/cognitive-complexity": ["error", 10], // [15]
      "max-depth": ["error", 3], // [4]
      "max-lines-per-function": ["error", { max: 40, skipBlankLines: true, skipComments: true }], // [50]
      "max-lines": ["error", { max: 250, skipBlankLines: true, skipComments: true }], // [300]
      "max-statements": ["error", 10], // [10]
      "@typescript-eslint/max-params": ["error", { max: 3 }], // [3]
      "max-nested-callbacks": ["error", 3], // [10]
      "sonarjs/expression-complexity": "error", // [max 3]
      "unicorn/max-nested-calls": "error", // [max 3]
      "import-x/max-dependencies": ["error", { max: 8, ignoreTypeImports: true }], // [10]
      // Branches: one way to write each shape.
      "no-nested-ternary": "error",
      "no-lonely-if": "error",
      "no-unneeded-ternary": "error",
      ...on("unicorn", ["no-useless-else", "no-lonely-if", "prefer-early-return", "prefer-continue", "prefer-combined-guards",
        "prefer-hoisting-branch-code", "prefer-boolean-return", "prefer-simplified-conditions", "no-negated-condition",
        "no-declarations-before-early-exit", "prefer-logical-operator-over-ternary", "prefer-switch"]),
      ...on("sonarjs", ["no-small-switch", "no-nested-switch", "no-inverted-boolean-check", "no-gratuitous-expressions",
        "no-all-duplicated-branches", "no-duplicated-branches", "no-identical-expressions", "no-selector-parameter"]),
      // Code that does nothing (no-useless-catch and no-useless-assignment come from js.configs.recommended).
      ...Object.fromEntries(["no-useless-return", "no-useless-rename", "no-useless-computed-key", "no-useless-concat", "no-useless-call",
        "arrow-body-style", "object-shorthand", "no-eval", "no-implicit-coercion"].map((r) => [r, "error"])),
      ...on("unicorn", ["no-unnecessary-parameters", "no-useless-spread", "no-useless-undefined", "no-useless-fallback-in-spread",
        "no-useless-promise-resolve-reject", "no-useless-switch-case", "no-useless-length-check", "no-useless-logical-operand",
        "no-useless-override", "no-useless-re-export", "no-useless-recursion", "no-useless-continue", "no-array-reduce", "prefer-export-from"]),
      ...on("sonarjs", ["prefer-immediate-return", "no-identical-functions", "no-commented-code", "redundant-type-aliases"]),
      "no-warning-comments": ["error", { terms: ["todo", "fixme", "xxx", "hack"], location: "start" }], // [todo, fixme, xxx; start]
      // Types and unions.
      "@typescript-eslint/switch-exhaustiveness-check": ["error", { allowDefaultCaseForExhaustiveSwitch: false, considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true }],
      "@typescript-eslint/no-unnecessary-condition": ["error", { checkTypePredicates: true }],
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/non-nullable-type-assertion-style": "off",
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "@typescript-eslint/strict-boolean-expressions": ["error", { allowNumber: false }],
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
      "@typescript-eslint/prefer-readonly": "error",
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      "@typescript-eslint/no-extraneous-class": ["error", { allowWithDecorator: true }],
      "@typescript-eslint/no-useless-empty-export": "error",
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-floating-promises": ["error", { allowForKnownSafeCalls: [{ from: "package", name: ["test", "it", "describe", "suite"], package: "node:test" }] }],
      "@typescript-eslint/no-unused-vars": ["error", { args: "all", argsIgnorePattern: "^_", caughtErrors: "all" }],
      // Structure.
      "import-x/no-cycle": ["error", { ignoreExternal: true }],
      "import-x/no-default-export": "error",
      "no-restricted-imports": ["error", { patterns: [{ regex: "^(\\.\\./)+(api|worker|web)/", message: "Cross-app import. Fix: move the shared type or schema into packages/contracts and import it from there; call the other app over its HTTP contract, never its source." }] }],
      // Agent patterns no published rule catches. All selectors live in this one array: a later config object replaces it.
      "no-restricted-syntax": ["error",
        ban(":function > TSTypeAnnotation TSUnknownKeyword", "Return type exposes `unknown`. Fix: parse the value at the boundary and return the parsed type (a discriminated union if it has variants)."),
        ban(FLAG_PAIR, "State mixes a boolean flag with nullable fields, so impossible combinations type-check. Fix: model it as a discriminated union, e.g. { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: string[] }."),
        ban("ClassDeclaration[abstract=true]", "Abstract base class: an abstraction needs two real users or a decision-register entry (D15). Fix: inline it into its one user, or name the second user in a D-NNN entry and add a files exception for this file in eslint.config.mjs."),
        ban(CATCH_NULL, "Catch hides the failure behind a null/undefined return. Fix: let the error propagate, rethrow with { cause }, or return a discriminated union such as { kind: 'err', reason }."),
        ban("CatchClause > BlockStatement[body.length=0], CatchClause > BlockStatement[body.length=1] > ExpressionStatement > CallExpression[callee.object.name='console']", "Catch swallows the error (empty, comment-only or log-only block). Fix: let it propagate, rethrow with { cause }, or handle one named failure in code."),
        ban(SKIP_TEST, `Skipped, focused or todo test. Fix: make the test pass now, or ${BLOCKED}.`),
        ban("ThrowStatement > NewExpression[callee.name='Error'] > Literal[value=/not implemented/i]", `Stub body. Fix: write the implementation now, or ${BLOCKED}.`),
      ],
    },
  },
  { files: ["**/*.test.{ts,mjs}", "**/test/**"],
    rules: { "max-lines-per-function": ["error", { max: 80, skipBlankLines: true, skipComments: true }], "max-statements": "off", "max-nested-callbacks": ["error", 4] } },
  { files: ["**/*.{js,mjs,cjs}"], rules: { "@typescript-eslint/explicit-module-boundary-types": "off", "local/no-jsdoc-cast": "error" } },
  // The framework loads these by default export: config files, the ESLint formatter, Next.js pages and layouts.
  { files: ["**/*.config.{js,mjs,cjs,ts}", "scripts/lint/agent-format.mjs", "apps/web/app/**/{page,layout}.tsx"], rules: { "import-x/no-default-export": "off" } },
];
