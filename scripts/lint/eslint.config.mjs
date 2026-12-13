// P001-A.LINT 1a (D-200; spec R1, R2): ESLint for own TS and JS, passed by path (-c). Inline config is off; an agreed
// exception is a files block here naming its D-NNN, with its register line. lint.mk gives the generated project.
import { existsSync, readdirSync } from "node:fs";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import sonarjs from "eslint-plugin-sonarjs";
import unicorn from "eslint-plugin-unicorn";
import importX, { createNodeResolver } from "eslint-plugin-import-x";
import globals from "globals";
import { local } from "./plugin.ts";

const ROOT = new URL("../..", import.meta.url).pathname;
const PLANTED = "scripts/test/lint/planted";
const PROJECT = process.env.LINT_TSCONFIG;
const SERVICE = {
  allowDefaultProject: [`${PLANTED}/lint-test-*/*.ts`, `${PLANTED}/probes/bnd/apps/api/src/*/*.ts`],
  defaultProject: "scripts/lint/tsconfig.json",
  maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 64,
};
const parserOptions =
  PROJECT === undefined
    ? { projectService: SERVICE, tsconfigRootDir: ROOT }
    : { project: PROJECT, tsconfigRootDir: process.cwd() };

// The boundary zones (choice 10): another part folder of apps/api/src only through its api.ts.
const SRC = "apps/api/src";
const parts = existsSync(SRC)
  ? readdirSync(SRC, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  : [];
/** @param {string} a @param {string} b */
const zone = (a, b) => ({
  target: `./${SRC}/${a}`,
  from: `./${SRC}/${b}`,
  except: ["./api.ts"],
  message: `Fix: import ../${b}/api.ts, the part's one door (D-200 choice 10).`,
});
const zones = parts.flatMap((a) => parts.filter((b) => b !== a).map((b) => zone(a, b)));

const SKIP_FIX =
  "make the test pass now; if it cannot pass in this pocket, delete it, set the pocket's ledger status to " +
  "`blocked` and write what blocks it (D13, D-177)";
const TEST = "/^(test|it|describe|suite)$/";
/** @param {string} prop */
const call = (prop) =>
  `CallExpression[callee.object.name=${TEST}][callee.property.name=${prop}], ` +
  `CallExpression[callee.name=${TEST}] > ObjectExpression > Property[key.name=${prop}]`;
/** @param {string} prefix @param {string[]} names */
const on = (prefix, names) => Object.fromEntries(names.map((n) => [`${prefix}${n}`, "error"]));
/** @param {string} selector @param {string} message */
const ban = (selector, message) => ({ selector, message });
/** @param {string} node @param {string} nullish */
const flagPair = (node, nullish) =>
  `${node}:has(TSPropertySignature > TSTypeAnnotation > TSBooleanKeyword)` +
  `:has(TSPropertySignature > TSTypeAnnotation > TSUnionType > ${nullish})`;
const FLAG_PAIR = ["TSInterfaceBody", "TSTypeLiteral"]
  .flatMap((n) => ["TSNullKeyword", "TSUndefinedKeyword"].map((k) => flagPair(n, k)))
  .join(", ");
const NODE_TEST = {
  from: "package",
  name: ["test", "it", "describe", "suite"],
  package: "node:test",
};
const STATE = "Fix: keep state in the database or the request (D-194).";
const AGENT = [
  ban(
    call("/^(skip|todo|expectFailure)$/"),
    `Skipped, todo or expectFailure test. Fix: ${SKIP_FIX}.`,
  ),
  ban(call("'only'"), "Focused test. Fix: remove `.only`."),
  ban(
    "ThrowStatement > NewExpression[callee.name='Error'] > Literal[value=/not implemented/i]",
    `Stub body. Fix: ${SKIP_FIX.replace("make the test pass now", "write the implementation now")}.`,
  ),
  ban(
    ":function > TSTypeAnnotation TSUnknownKeyword",
    "Return type exposes `unknown`. Fix: parse the value at the boundary and return the parsed type.",
  ),
  ban(
    FLAG_PAIR,
    "A boolean flag beside optional fields lets impossible states type-check. Fix: a discriminated union.",
  ),
  ban(
    "ClassDeclaration[abstract=true]",
    "Abstract base class: an abstraction needs two real users (D15). Fix: inline it into its one user.",
  ),
  ban(
    "CatchClause > BlockStatement > ReturnStatement[argument=null], " +
      "CatchClause > BlockStatement > ReturnStatement > Literal[raw='null'], " +
      "CatchClause > BlockStatement > ReturnStatement > Identifier[name='undefined']",
    "Catch hides the failure behind an empty return. Fix: let it propagate, or rethrow with { cause }.",
  ),
  ban(
    "CatchClause > BlockStatement[body.length=0], " +
      "CatchClause > BlockStatement[body.length=1] > ExpressionStatement > CallExpression[callee.object.name='console']",
    "Catch swallows the error. Fix: let it propagate, rethrow with { cause }, or handle one named failure.",
  ),
];
const SCALE = [
  ban(
    "CallExpression[callee.name=/Sync$/], CallExpression[callee.property.name=/Sync$/]",
    "A *Sync call blocks every request on this instance. Fix: the async API (D-194).",
  ),
  ban(
    ":matches(Program, Program > ExportNamedDeclaration) > VariableDeclaration[kind=/^(let|var)$/]",
    `Module-level let or var. ${STATE}`,
  ),
  ban(
    ":matches(Program, Program > ExportNamedDeclaration) > VariableDeclaration NewExpression[callee.name=/^(Map|Set)$/]",
    `Module-level new Map or new Set. ${STATE}`,
  ),
];
const CROSS_APP = {
  patterns: [
    {
      regex: "^(\\.\\./)+(api|worker|web)/",
      message: "Cross-app import. Fix: move the shared type into packages/contracts and import it.",
    },
  ],
};

export default [
  { ignores: ["**/dist/**", "**/node_modules/**"] },
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" } },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: { globals: globals.node, parserOptions },
    plugins: { sonarjs, unicorn, "import-x": importX, local },
    settings: {
      "import-x/extensions": [".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"],
      "import-x/resolver-next": [createNodeResolver({ extensions: [".ts", ".js"] })],
    },
    rules: {
      complexity: ["error", { max: 8, variant: "modified" }],
      "max-depth": ["error", 3],
      "max-lines-per-function": ["error", { max: 40, skipBlankLines: true, skipComments: true }],
      "max-lines": ["error", { max: 250, skipBlankLines: true, skipComments: true }],
      "@typescript-eslint/max-params": ["error", { max: 3 }],
      "max-nested-callbacks": ["error", 3],
      "sonarjs/expression-complexity": ["error", { max: 2 }],
      "import-x/max-dependencies": ["error", { max: 8, ignoreTypeImports: true }],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": true, "ts-ignore": true, "ts-nocheck": true },
      ],
      ...on("", ["no-nested-ternary", "no-lonely-if", "no-unneeded-ternary", "no-useless-return"]),
      ...on("", ["no-useless-rename", "no-useless-computed-key", "no-useless-concat", "no-eval"]),
      ...on("", [
        "no-useless-call",
        "arrow-body-style",
        "object-shorthand",
        "no-implicit-coercion",
      ]),
      ...on("unicorn/", [
        "no-useless-else",
        "no-lonely-if",
        "prefer-early-return",
        "prefer-continue",
      ]),
      ...on("unicorn/", ["prefer-combined-guards", "prefer-hoisting-branch-code", "prefer-switch"]),
      ...on("unicorn/", [
        "prefer-boolean-return",
        "prefer-simplified-conditions",
        "no-array-reduce",
      ]),
      ...on("unicorn/", ["no-negated-condition", "no-declarations-before-early-exit"]),
      ...on("unicorn/", ["prefer-logical-operator-over-ternary"]),
      ...on("unicorn/", ["no-unnecessary-parameters", "no-useless-spread", "no-useless-undefined"]),
      ...on("unicorn/", ["no-useless-fallback-in-spread", "no-useless-promise-resolve-reject"]),
      ...on("unicorn/", [
        "no-useless-switch-case",
        "no-useless-length-check",
        "no-useless-override",
      ]),
      ...on("unicorn/", [
        "no-useless-logical-operand",
        "no-useless-re-export",
        "prefer-export-from",
      ]),
      ...on("unicorn/", ["no-useless-recursion", "no-useless-continue"]),
      ...on("sonarjs/", ["no-small-switch", "no-nested-switch", "no-inverted-boolean-check"]),
      ...on("sonarjs/", ["no-gratuitous-expressions", "no-all-duplicated-branches"]),
      ...on("sonarjs/", ["no-duplicated-branches", "no-identical-expressions"]),
      ...on("sonarjs/", ["prefer-immediate-return", "no-identical-functions", "no-commented-code"]),
      ...on("sonarjs/", ["no-selector-parameter", "redundant-type-aliases"]),
      "no-warning-comments": [
        "error",
        { terms: ["todo", "fixme", "xxx", "hack"], location: "start" },
      ],
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        {
          allowDefaultCaseForExhaustiveSwitch: false,
          considerDefaultExhaustiveForUnions: false,
          requireDefaultForNonUnion: true,
        },
      ],
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "@typescript-eslint/strict-boolean-expressions": ["error", { allowNumber: false }],
      "@typescript-eslint/no-floating-promises": ["error", { allowForKnownSafeCalls: [NODE_TEST] }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/prefer-readonly": "error",
      "@typescript-eslint/no-useless-empty-export": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { args: "all", argsIgnorePattern: "^_", caughtErrors: "all" },
      ],
      "import-x/no-cycle": ["error", { ignoreExternal: true }],
      "import-x/no-default-export": "error",
      "import-x/no-unresolved": "error",
      ...(zones.length > 0 ? { "import-x/no-restricted-paths": ["error", { zones }] } : {}),
      "no-restricted-imports": ["error", CROSS_APP],
      "no-restricted-syntax": ["error", ...AGENT],
    },
  },
  {
    files: ["**/apps/api/src/**"],
    rules: { "no-await-in-loop": "error", "no-restricted-syntax": ["error", ...AGENT, ...SCALE] },
  },
  {
    files: ["**/*.{js,mjs,cjs}"],
    rules: {
      "@typescript-eslint/explicit-module-boundary-types": "off",
      "local/no-jsdoc-cast": "error",
    },
  },
  {
    files: ["**/eslint.config.mjs", "**/*.config.{js,mjs,ts}", "scripts/lint/agent-format.ts"],
    rules: { "import-x/no-default-export": "off" },
  },
];
