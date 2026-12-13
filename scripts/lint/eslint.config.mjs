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
const TEST_CALL = `CallExpression:matches([callee.name=${TEST}], [callee.property.name=${TEST}])`;
// A test method (test.skip), an option of a test or a subtest (t.test), a call inside a test's callback (t.skip()), and,
// in a file that imports node:test, an options object held in a variable.
/** @param {string} prop */
const call = (prop) =>
  `CallExpression[callee.object.name=${TEST}][callee.property.name=${prop}], ` +
  `${TEST_CALL} > ObjectExpression > Property[key.name=${prop}], ` +
  `${TEST_CALL} > :function CallExpression[callee.property.name=${prop}], ` +
  `Program:has(ImportDeclaration[source.value='node:test']) ` +
  `VariableDeclarator > ObjectExpression > Property[key.name=${prop}]`;
const THROWN = "ThrowStatement > :matches(NewExpression, CallExpression)[callee.name='Error']";
const CATCH_RETURN = "CatchClause > BlockStatement > ReturnStatement";
const EMPTY =
  ":matches(ArrayExpression[elements.length=0], ObjectExpression[properties.length=0], Literal[value=''], " +
  "Literal[raw='null'], Identifier[name='undefined'])";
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
    `${THROWN} > Literal[value=/not implemented/i], ` +
      `${THROWN} > TemplateLiteral > TemplateElement[value.raw=/not implemented/i]`,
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
    `${CATCH_RETURN}[argument=null], ${CATCH_RETURN} > ${EMPTY}, ` +
      `CallExpression[callee.property.name='catch'] > ArrowFunctionExpression > :matches(Literal, ${EMPTY})`,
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
    "CallExpression[callee.name=/Sync$/], CallExpression[callee.property.name=/Sync$/], " +
      "ImportSpecifier[imported.name=/Sync$/]",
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

// The rules on at their defaults, by full id so a search for one finds it (choices 6, 17).
const ON = `
  no-nested-ternary no-lonely-if no-unneeded-ternary no-useless-return no-useless-rename
  no-useless-computed-key no-useless-concat no-eval no-useless-call arrow-body-style
  object-shorthand no-implicit-coercion
  unicorn/no-useless-else unicorn/no-lonely-if unicorn/prefer-early-return unicorn/prefer-continue
  unicorn/prefer-combined-guards unicorn/prefer-hoisting-branch-code unicorn/prefer-switch
  unicorn/prefer-boolean-return unicorn/prefer-simplified-conditions unicorn/no-array-reduce
  unicorn/no-negated-condition unicorn/no-declarations-before-early-exit
  unicorn/prefer-logical-operator-over-ternary unicorn/no-unnecessary-parameters
  unicorn/no-useless-spread unicorn/no-useless-undefined unicorn/no-useless-fallback-in-spread
  unicorn/no-useless-promise-resolve-reject unicorn/no-useless-switch-case
  unicorn/no-useless-length-check unicorn/no-useless-override unicorn/no-useless-logical-operand
  unicorn/no-useless-re-export unicorn/prefer-export-from unicorn/no-useless-recursion
  unicorn/no-useless-continue
  sonarjs/no-small-switch sonarjs/no-nested-switch sonarjs/no-inverted-boolean-check
  sonarjs/no-gratuitous-expressions sonarjs/no-all-duplicated-branches
  sonarjs/no-duplicated-branches sonarjs/no-identical-expressions sonarjs/prefer-immediate-return
  sonarjs/no-identical-functions sonarjs/no-commented-code sonarjs/no-selector-parameter
  sonarjs/redundant-type-aliases
`
  .trim()
  .split(/\s+/);

export default [
  { linterOptions: { noInlineConfig: true } },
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
      "import-x/max-dependencies": ["error", { max: 8 }],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": true, "ts-ignore": true, "ts-nocheck": true },
      ],
      ...Object.fromEntries(ON.map((id) => [id, "error"])),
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
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        {
          allowAny: false,
          allowBoolean: false,
          allowNever: false,
          allowNullish: false,
          allowNumber: true,
          allowRegExp: false,
        },
      ],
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
    files: ["scripts/lint/eslint.config.mjs", "scripts/lint/agent-format.ts"],
    rules: { "import-x/no-default-export": "off" },
  },
];
