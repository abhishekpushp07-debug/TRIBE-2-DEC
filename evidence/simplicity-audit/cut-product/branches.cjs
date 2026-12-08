// Counts decision points (branches) per file with the TypeScript AST: if, ?:, case, catch, loops, &&, ||, ??.
const ts = require(process.argv[2]); const fs = require("fs");
const files = process.argv.slice(3); let total = 0;
for (const f of files) {
  const src = ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true);
  let n = 0;
  const visit = (node) => {
    switch (node.kind) {
      case ts.SyntaxKind.IfStatement: case ts.SyntaxKind.ConditionalExpression: case ts.SyntaxKind.CaseClause:
      case ts.SyntaxKind.CatchClause: case ts.SyntaxKind.ForStatement: case ts.SyntaxKind.ForOfStatement:
      case ts.SyntaxKind.ForInStatement: case ts.SyntaxKind.WhileStatement: case ts.SyntaxKind.DoStatement: n++; break;
      case ts.SyntaxKind.BinaryExpression: { const k = node.operatorToken.kind;
        if (k === ts.SyntaxKind.AmpersandAmpersandToken || k === ts.SyntaxKind.BarBarToken || k === ts.SyntaxKind.QuestionQuestionToken) n++; }
    }
    ts.forEachChild(node, visit);
  };
  visit(src); total += n; console.log(String(n).padStart(4), f);
}
console.log(String(total).padStart(4), "TOTAL");
