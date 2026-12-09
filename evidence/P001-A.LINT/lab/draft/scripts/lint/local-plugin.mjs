// @ts-check
// Local rules for what no published rule catches. Each message says how to fix the problem.
const JSDOC_CAST = /^\*\s*@type\s*\{\s*(?!const\s*\})(.+?)\s*\}\s*$/s; // `{const}` is allowed

/** @type {import("eslint").Rule.RuleModule} */
const noJsdocCast = {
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
          if (type !== undefined && c.loc && source.getTokenAfter(c)?.value === "(") context.report({ loc: c.loc, messageId: "cast", data: { type } });
        }
      },
    };
  },
};

export const local = { rules: { "no-jsdoc-cast": noJsdocCast } };
