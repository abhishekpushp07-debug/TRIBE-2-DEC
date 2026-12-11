// P006 E/G/H/O (REQ-1505, 1507, 1514, 1515, Q-1504): lints for the Expo app.
//   every screen in app/ renders a StateView; each screen name it uses has all five states (title and body) in en and hi;
//   every en string exists in hi; controls are kit Buttons with a label (no raw Pressable/Touchable outside the kit);
//   network calls only through the generated contract client; plain storage only in src/platform/kv.ts.
//   node scripts/mobile-lint.mjs <app dir>
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, extname, join, relative } from "node:path";
const dir = process.argv[2]; const STATES = ["loading", "empty", "ready", "failed", "access_changed"];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return f === "node_modules" || f === "dist" ? [] : statSync(p).isDirectory() ? walk(p) : /\.(tsx?|json)$/.test(f) ? [p] : []; });
const en = JSON.parse(readFileSync(join(dir, "src/i18n/en.json"), "utf8")), hi = JSON.parse(readFileSync(join(dir, "src/i18n/hi.json"), "utf8"));
const at = (o, k) => k.split(".").reduce((x, p) => (x && typeof x === "object" ? x[p] : undefined), o);
const leaves = (o, pre = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? leaves(v, `${pre}${k}.`) : [`${pre}${k}`]));
const problems = []; let missingCopy = 0, missingHi = 0; const names = new Set();
// P001-A.SUITE R3, F4, G1, SN1-SN5: a session key is a "tribe.session…" literal (a template too) or a constant bound to one
// (`as const` and `satisfies` allowed). An exported constant is a key in every file, also under an import alias, as ns.NAME or ns["NAME"], and
// under every name a re-export gives it (followed until no new name appears). Its one allowed use is the first argument of a
// secure-store call (`secure.get/set/remove`, `x.secure.…`, with `?.` too; `insecure.` is not one); any other use is a leak, and so is a key
// literal in a .json file: keys live in code. Read: every .ts, .tsx, .js and .jsx file under the app but tests (they hold
// fake stores), and every .json but package files and lockfiles; node_modules, build output and dot-folders are skipped.
// With typescript in the repo's node_modules each file is parsed; without it the file is read line by line with comments
// taken out, a statement wrapped over at most 5 more lines joined first. No pattern spans a file. In both readers a key is a
// string that starts with tribe.session (version 3): text that only mentions it is not one.
const SESSION = /^tribe\.session/, SECURE = new Set(["get", "set", "remove"]), SKIP = new Set(["node_modules", "dist", "build", "web-build"]);
const tsDir = join(import.meta.dirname, "..", "node_modules", "typescript"), ts = existsSync(tsDir) ? createRequire(import.meta.url)(tsDir) : null;
const tree = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return !statSync(p).isDirectory() ? [p] : f.startsWith(".") || SKIP.has(f) ? [] : tree(p); });
const all = tree(dir), sources = all.filter((f) => /\.[jt]sx?$/.test(f) && !/\.test\.[jt]sx?$/.test(f));
const jsons = all.filter((f) => /\.json$/.test(f) && !/^(package|package-lock|npm-shrinkwrap)\.json$|-lock\.json$/.test(basename(f)));
const code = [...walk(join(dir, "app")), ...walk(join(dir, "src"))].filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f));
// The parser: keys are found by node kind, and each use is judged by where it sits.
const parsed = new Map(), KIND = { ".tsx": "TSX", ".jsx": "JSX", ".js": "JS" };
const parse = (f) => { if (!parsed.has(f)) parsed.set(f, ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind[KIND[extname(f)] ?? "TS"])); return parsed.get(f); };
const visit = (n, fn) => { fn(n); ts.forEachChild(n, (c) => visit(c, fn)); };
const isKeyText = (n) => (ts.isStringLiteralLike(n) && SESSION.test(n.text)) || (ts.isTemplateExpression(n) && SESSION.test(n.head.text));
const wraps = (e) => ts.isAsExpression(e) || ts.isSatisfiesExpression(e);  // `as const`, `satisfies string` (version 3)
const unwrap = (e) => (e && wraps(e) ? unwrap(e.expression) : e);
const isBinding = (n) => ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer !== undefined && isKeyText(unwrap(n.initializer));
const isSecureCall = (c) => ts.isPropertyAccessExpression(c) && SECURE.has(c.name.text) && ((ts.isIdentifier(c.expression) && c.expression.text === "secure") || (ts.isPropertyAccessExpression(c.expression) && c.expression.name.text === "secure"));
// An identifier that names a key without using it: a binding, an import, or a re-export (not one as default).
const isNameSlot = (n, p = n.parent) => ts.isImportSpecifier(p) || (ts.isExportSpecifier(p) && p.name.text !== "default") || ((ts.isPropertyAccessExpression(p) || ts.isVariableDeclaration(p)) && p.name === n);
function parsedKeys(f, exported) {
  const keys = new Set(exported), out = new Set(), specs = [];
  visit(parse(f), (n) => {
    if (isBinding(n)) { keys.add(n.name.text); if (ts.getCombinedModifierFlags(n) & ts.ModifierFlags.Export) out.add(n.name.text); }
    if (ts.isImportSpecifier(n) && exported.has((n.propertyName ?? n.name).text)) keys.add(n.name.text);
    if (ts.isExportSpecifier(n)) specs.push([(n.propertyName ?? n.name).text, n.name.text]);
  });
  for (const [from, to] of specs) if (keys.has(from) && to !== "default") out.add(to);
  return { keys, out };
}
function leaksParsed(f, exported) {
  const { keys } = parsedKeys(f, exported); let leak = false;
  visit(parse(f), (n) => {
    let use = null;
    if (isKeyText(n)) { let q = n; while (wraps(q.parent)) q = q.parent; use = isBinding(q.parent) && q.parent.initializer === q ? null : q; }
    else if (ts.isPropertyAccessExpression(n) && exported.has(n.name.text)) use = n; // ns.NAME
    else if (ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) && exported.has(n.argumentExpression.text)) use = n; // ns["NAME"]
    else if (ts.isIdentifier(n) && keys.has(n.text) && !isNameSlot(n)) use = n;
    if (use && !(ts.isCallExpression(use.parent) && use.parent.arguments[0] === use && isSecureCall(use.parent.expression))) leak = true;
  });
  return leak;
}
// Line by line. Comments go first (a /* */ comment or a template may run on); string contents stay.
function uncomment(lines) {
  let block = false, quote = "";
  return lines.map((l) => {
    let out = ""; if (quote !== "`") quote = "";
    for (let i = 0; i < l.length; i++) {
      const c = l[i], d = l[i + 1];
      if (block) { if (c === "*" && d === "/") { block = false; i++; } continue; }
      if (quote) { out += c; if (c === "\\") out += l[++i] ?? ""; else if (c === quote) quote = ""; continue; }
      if (c === "/" && d === "/") break;
      if (c === "/" && d === "*") { block = true; i++; out += " "; continue; }
      if (c === '"' || c === "'" || c === "`") quote = c;
      out += c;
    }
    return out;
  });
}
// A line with an open parenthesis, or ending in `=`, takes up to 5 following lines: a wrapped call or constant is one statement.
const depth = (l) => { const s = l.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, ""); return (s.match(/\(/g) ?? []).length - (s.match(/\)/g) ?? []).length; };
function statements(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) { let l = lines[i]; for (let k = 0; k < 5 && i + 1 < lines.length && (depth(l) > 0 || /(^|[^=!<>])=\s*$/.test(l)); k++) l += ` ${lines[++i]}`; out.push(l); }
  return out;
}
// Each statement is split into its import or export list (on one line, or a `{` list whose middle lines hold only names) and
// the rest. A binding or an import alias of an exported key adds a key; a re-export of a key adds an exported name.
const KEY = String.raw`["'\x60]tribe\.session[^"'\x60]*["'\x60]`, BIND = String.raw`\b(export\s+)?(?:const|let|var)\s+([A-Za-z_]\w*)\s*(?::[^=;]+)?=\s*${KEY}`;
const LIST_ONE = { import: /^\s*import\s[^("'\x60]*?\bfrom\s*["'][^"']*["'];?/, export: /^\s*export\s+(?:type\s+)?\{[\s\w$,]*\}(?:\s*from\s*["'][^"']*["'])?\s*;?/ };
const LIST_OPEN = /^\s*(import|export)\s+(?:type\s+)?(?:[A-Za-z_]\w*\s*,\s*)?\{[\s\w$,]*$/, LIST_MID = /^[\s\w$,]*$/, LIST_END = /^[\s\w$,]*\}(?:\s*from\s*["'][^"']*["'])?\s*;?/;
function lineKeys(f, exported) {
  const keys = new Set(exported), out = new Set(), parts = []; let open = "";
  for (const l of statements(uncomment(readFileSync(f, "utf8").split("\n")))) {
    let kind = open, text = "";
    // A middle line keeps the list open; any other line ends it, also a } line that the end pattern takes whole (version 3).
    if (open) { const mid = LIST_MID.test(l); text = mid ? l : (LIST_END.exec(l)?.[0] ?? ""); if (!mid) open = ""; }
    else if ((text = LIST_ONE.import.exec(l)?.[0] ?? "")) kind = "import";
    else if ((text = LIST_ONE.export.exec(l)?.[0] ?? "")) kind = "export";
    else { const m = LIST_OPEN.exec(l); if (m) { kind = open = m[1]; text = l; } }
    parts.push({ kind, text, rest: kind === "export" && /\bas\s+default\b/.test(text) ? l : l.slice(text.length) });
  }
  for (const { rest } of parts) for (const m of rest.matchAll(new RegExp(BIND, "g"))) { keys.add(m[2]); if (m[1]) out.add(m[2]); }
  for (const { kind, text } of parts) if (kind === "import") for (const m of text.matchAll(/\b([A-Za-z_]\w*)\s+as\s+([A-Za-z_]\w*)/g)) if (exported.has(m[1])) keys.add(m[2]);
  for (const { kind, text } of parts) if (kind === "export") for (const s of text.replace(/^[^{]*\{/, "").replace(/\}.*$/, "").split(",")) {
    const m = /^\s*([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?\s*$/.exec(s); if (m && keys.has(m[1]) && (m[2] ?? m[1]) !== "default") out.add(m[2] ?? m[1]); }
  return { keys, out, parts };
}
function leaksByLines(f, exported) {
  const { keys, parts } = lineKeys(f, exported), names = [...keys].map((n) => String.raw`(?:[A-Za-z_]\w*\.)?${n}\b|[A-Za-z_]\w*\[\s*["']${n}["']\s*\]`);
  const call = new RegExp(String.raw`\bsecure\??\.(?:get|set|remove)(?:\?\.)?\(\s*(?:${[KEY, ...names].join("|")})`, "g");
  return parts.map(({ rest }) => rest.replace(new RegExp(BIND, "g"), "").replace(call, "")).some((l) => /["'\x60]tribe\.session/.test(l) || [...keys].some((n) => new RegExp(String.raw`\b${n}\b`).test(l)));
}
const exported = new Set();
for (let size = -1; size !== exported.size;) { size = exported.size; for (const f of sources) for (const n of (ts ? parsedKeys : lineKeys)(f, exported).out) exported.add(n); }
const leaksSession = (f) => (/\.json$/.test(f) ? uncomment(readFileSync(f, "utf8").split("\n")).some((l) => /["']tribe\.session/.test(l)) : (ts ? leaksParsed : leaksByLines)(f, exported));
const screens = walk(join(dir, "app")).filter((f) => /\.tsx$/.test(f) && !/(_layout|\+html|\+not-found)\.tsx$/.test(f));
for (const f of screens) { const s = readFileSync(f, "utf8"); const r = relative(dir, f);
  if (!s.includes("<StateView")) problems.push(`${r}: no StateView (every screen shows one of the five states)`);
  for (const m of s.matchAll(/<StateView[^>]*screen="([a-z_]+)"/g)) names.add(m[1]); }
for (const n of names) for (const st of STATES) for (const part of ["title", "body"]) for (const [lang, d] of [["en", en], ["hi", hi]]) {
  const v = at(d, `states.${n}.${st}.${part}`); if (typeof v !== "string" || !v.trim()) { missingCopy++; problems.push(`${lang}: states.${n}.${st}.${part} missing`); } }
// "test.*" keys exist only in English on purpose: they prove the fallback (core.test.ts F).
for (const k of leaves(en).filter((k) => !k.startsWith("test."))) { const v = at(hi, k); if (typeof v !== "string" || !v.trim()) { missingHi++; problems.push(`hi: ${k} missing`); } }
for (const f of code) { const s = readFileSync(f, "utf8"); const r = relative(dir, f);
  if (r !== join("src", "ui", "kit.tsx") && /<(Pressable|TouchableOpacity|TouchableHighlight|TouchableWithoutFeedback)\b/.test(s)) problems.push(`${r}: raw Pressable (use the kit Button: labelled, 48dp)`);
  for (const m of s.matchAll(/<Button\b([^>]*?)\/?>/gs)) if (!/\blabel=/.test(m[1])) problems.push(`${r}: Button without label`);
  if (r !== join("src", "api", "client.gen.ts") && /\bfetch\(/.test(s)) problems.push(`${r}: fetch outside the typed client`);
  if (r !== join("src", "platform", "kv.ts") && /@react-native-async-storage/.test(s)) problems.push(`${r}: plain storage outside src/platform/kv.ts`); }
for (const f of [...sources, ...jsons]) if (leaksSession(f)) problems.push(`${relative(dir, f)}: session material outside the secure store`);
console.log(JSON.stringify({ mobile_lint_ok: problems.length === 0, screens: screens.length, screen_names: [...names], missing_copy: missingCopy, missing_hi: missingHi, session_reader: ts ? "typescript" : "lines", problems }));
process.exit(problems.length ? 1 : 0);
