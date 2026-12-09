import type { Rule } from "eslint";
const noEval: Rule.RuleModule = { meta: { type: "problem", messages: { no: "no eval. Fix: parse instead." }, schema: [] }, create: (context) => ({ CallExpression(node) { if (node.callee.type === "Identifier" && node.callee.name === "evil") context.report({ node, messageId: "no" }); } }) };
export default { rules: { "no-evil": noEval } };
