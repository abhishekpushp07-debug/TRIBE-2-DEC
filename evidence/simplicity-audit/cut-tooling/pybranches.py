# Count decision points (mccabe-style) over a whole Python file, top level included, and the functions.
import ast, json, sys
src = open(sys.argv[1], encoding="utf-8").read()
tree = ast.parse(src)
d = fns = 0
for n in ast.walk(tree):
    if isinstance(n, (ast.If, ast.For, ast.AsyncFor, ast.While, ast.IfExp, ast.ExceptHandler, ast.With, ast.AsyncWith, ast.Assert)):
        d += 1 if not isinstance(n, (ast.With, ast.AsyncWith, ast.Assert)) else 0
    elif isinstance(n, ast.BoolOp):
        d += len(n.values) - 1
    elif isinstance(n, ast.comprehension):
        d += 1 + len(n.ifs)
    elif isinstance(n, ast.match_case):
        d += 1
    if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)):
        fns += 1
print(json.dumps({"file": sys.argv[1].split("scratchpad/").pop(), "decision_points": d, "functions": fns}))
