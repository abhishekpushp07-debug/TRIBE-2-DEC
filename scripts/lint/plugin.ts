// P001-A.LINT 1a (D-200 choice 6): the local rule no published rule has, with its fix text. The JS-only block of
// eslint.config.mjs turns it on until the last own .mjs converts.
import type { Rule } from "eslint";

const JSDOC_CAST = /^\*\s*@type\s*\{\s*(?!const\s*\})(.+?)\s*\}\s*$/su;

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
