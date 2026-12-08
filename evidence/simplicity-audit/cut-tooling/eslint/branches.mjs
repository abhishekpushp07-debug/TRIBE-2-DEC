// Count decision points (ESLint `complexity` increments) over a whole file, top level included, and the functions.
import { readFileSync } from "node:fs";
import * as espree from "espree";
const src = readFileSync(process.argv[2], "utf8").replace(/^#!.*/, "");
const ast = espree.parse(src, { ecmaVersion: "latest", sourceType: "module", loc: true });
let d = 0, fns = 0;
const walk = (n) => {
  if (!n || typeof n.type !== "string") return;
  switch (n.type) {
    case "IfStatement": case "ConditionalExpression": case "ForStatement": case "ForInStatement": case "ForOfStatement":
    case "WhileStatement": case "DoWhileStatement": case "CatchClause": case "AssignmentPattern": d++; break;
    case "LogicalExpression": d++; break;
    case "AssignmentExpression": if (["&&=", "||=", "??="].includes(n.operator)) d++; break;
    case "SwitchCase": if (n.test) d++; break;
    case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunctionExpression": fns++; break;
  }
  if ((n.type === "MemberExpression" || n.type === "CallExpression") && n.optional) d++;
  for (const k of Object.keys(n)) { if (k === "parent" || k === "loc" || k === "range") continue; const v = n[k];
    if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v.type === "string") walk(v); }
};
walk(ast);
console.log(JSON.stringify({ file: process.argv[2].split("scratchpad/").pop(), decision_points: d, functions: fns }));
