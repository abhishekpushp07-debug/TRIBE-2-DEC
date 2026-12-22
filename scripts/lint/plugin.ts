// P001-A.LINT 1a (D-200 choice 6): the local rule no published rule has, with its fix text. The JS-only block of
// eslint.config.mjs turns it on until the last own .mjs converts.
import type { Rule } from "eslint";

// A JSDoc block holding `@type {…}` anywhere, described or over several lines; followed by `(`, tsc reads it as a cast.
const JSDOC_CAST = /^\*.*?@type\s*\{\s*(?!const\s*\})(.+?)\s*\}/su;

const noJsdocCast: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow JSDoc type casts, the JavaScript form of an `as` cast" },
    schema: [],
    messages: {
      cast: "JSDoc cast `/** @type {{{type}}} */ (…)` hides a wrong type, like `as`. Fix: check the value at the boundary (a parser or a type guard that narrows it), or type the source so no cast is needed. Only `{const}` is allowed.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    return {
      Program() {
        for (const c of source.getAllComments()) {
          const type = JSDOC_CAST.exec(c.value)?.[1];
          if (type === undefined || c.loc == null || source.getTokenAfter(c)?.value !== "(")
            continue;
          context.report({ loc: c.loc, messageId: "cast", data: { type } });
        }
      },
    };
  },
};

export const local = { rules: { "no-jsdoc-cast": noJsdocCast } };

const OFF = "off" as const;
/** The agreed exceptions, by file; each new one needs its line in the decision register. */
export const EXCEPTIONS = [
  {
    // ESLint itself reads these two through their default export.
    files: ["scripts/lint/eslint.config.mjs", "scripts/lint/agent-format.ts"],
    rules: { "import-x/no-default-export": OFF },
  },
  {
    // D-244: a test reads database rows and HTTP answers, both `any`; its assertions check them.
    files: ["{apps,db,packages}/**/test/**", "{apps,db,packages}/**/*.test.{ts,mjs}"],
    rules: {
      "@typescript-eslint/no-unsafe-argument": OFF,
      "@typescript-eslint/no-unsafe-assignment": OFF,
      "@typescript-eslint/no-unsafe-call": OFF,
      "@typescript-eslint/no-unsafe-member-access": OFF,
      "@typescript-eslint/no-unsafe-return": OFF,
    },
  },
];
