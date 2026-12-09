// P006 E/G/H/O (REQ-1505, 1507, 1514, 1515, Q-1504): lints for the Expo app.
//   every screen in app/ renders a StateView; each screen name it uses has all five states (title and body) in en and hi;
//   every en string exists in hi; controls are kit Buttons with a label (no raw Pressable/Touchable outside the kit);
//   network calls only through the generated contract client; plain storage only in src/platform/kv.ts.
//   node scripts/mobile-lint.mjs <app dir>
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
const dir = process.argv[2]; const STATES = ["loading", "empty", "ready", "failed", "access_changed"];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return f === "node_modules" || f === "dist" ? [] : statSync(p).isDirectory() ? walk(p) : /\.(tsx?|json)$/.test(f) ? [p] : []; });
const en = JSON.parse(readFileSync(join(dir, "src/i18n/en.json"), "utf8")), hi = JSON.parse(readFileSync(join(dir, "src/i18n/hi.json"), "utf8"));
const at = (o, k) => k.split(".").reduce((x, p) => (x && typeof x === "object" ? x[p] : undefined), o);
const leaves = (o, pre = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? leaves(v, `${pre}${k}.`) : [`${pre}${k}`]));
const problems = []; let missingCopy = 0, missingHi = 0; const names = new Set();
// P001-A.SUITE R3, F4, G1: a session key is a "tribe.session…" literal (a template too) or a constant bound to one, in any
// code file; an exported constant is a key in every file, also under an import alias or as namespace.NAME. Its one allowed use
// is the first argument of a secure-store call (`secure.get/set/remove`, `x.secure.…`; `insecure.` is not one); any other use
// is a leak. With typescript in the repo's node_modules each file is parsed; without it each line is read on its own. No
// pattern here spans lines, so no import, import() call or string can hide the lines after it.
const SESSION = /^tribe\.session/, SECURE = new Set(["get", "set", "remove"]);
const tsDir = join(import.meta.dirname, "..", "node_modules", "typescript"), ts = existsSync(tsDir) ? createRequire(import.meta.url)(tsDir) : null;
const code = [...walk(join(dir, "app")), ...walk(join(dir, "src"))].filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f));
// The parser: keys are found by node kind, and each use is judged by where it sits.
const parse = (f) => ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const visit = (n, fn) => { fn(n); ts.forEachChild(n, (c) => visit(c, fn)); };
const isKeyText = (n) => (ts.isStringLiteralLike(n) && SESSION.test(n.text)) || (ts.isTemplateExpression(n) && SESSION.test(n.head.text));
const isBinding = (n) => ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer !== undefined && isKeyText(n.initializer);
const isSecureCall = (c) => ts.isPropertyAccessExpression(c) && SECURE.has(c.name.text) && ((ts.isIdentifier(c.expression) && c.expression.text === "secure") || (ts.isPropertyAccessExpression(c.expression) && c.expression.name.text === "secure"));
function leaksParsed(f, exported) {
  const sf = parse(f), keys = new Set(exported); let leak = false;
  visit(sf, (n) => { if (isBinding(n)) keys.add(n.name.text); if (ts.isImportSpecifier(n) && exported.has((n.propertyName ?? n.name).text)) keys.add(n.name.text); });
  visit(sf, (n) => {
    const p = n.parent; let use = null;
    if (isKeyText(n)) use = isBinding(p) && p.initializer === n ? null : n;
    else if (ts.isPropertyAccessExpression(n) && exported.has(n.name.text)) use = n; // namespace.NAME
    else if (ts.isIdentifier(n) && keys.has(n.text) && !ts.isImportSpecifier(p) && !((ts.isPropertyAccessExpression(p) || ts.isVariableDeclaration(p)) && p.name === n)) use = n;
    if (use && !(ts.isCallExpression(use.parent) && use.parent.arguments[0] === use && isSecureCall(use.parent.expression))) leak = true;
  });
  return leak;
}
// Line by line: a binding, an import statement (on one line, or a `{` list whose middle lines hold only names) and a
// secure-store call are taken out of each line; a key name or a "tribe.session" literal left over is a leak.
const KEY = String.raw`["'\x60]tribe\.session[^"'\x60]*["'\x60]`, BIND = String.raw`\b(export\s+)?(?:const|let|var)\s+([A-Za-z_]\w*)\s*(?::[^=;]+)?=\s*${KEY}`;
const lines = (f) => readFileSync(f, "utf8").split("\n");
function leaksByLines(f, exported) {
  const keys = new Set(exported); let open = false;
  const rest = lines(f).map((l) => {
    for (const m of l.matchAll(new RegExp(BIND, "g"))) keys.add(m[2]);
    let text = "";
    if (open) { open = /^[\s\w$,]*$/.test(l); text = open ? l : (/^[\s\w$,]*\}\s*from\s*["'][^"']*["'];?/.exec(l)?.[0] ?? ""); }
    else { text = /^\s*import\s[^("'\x60]*?\bfrom\s*["'][^"']*["'];?/.exec(l)?.[0] ?? ""; if (!text && /^\s*import\s+[\w$\s,]*\{[\s\w$,]*$/.test(l)) { text = l; open = true; } }
    for (const n of exported) for (const m of text.matchAll(new RegExp(String.raw`\b${n}\s+as\s+([A-Za-z_]\w*)`, "g"))) keys.add(m[1]);
    return l.slice(text.length);
  });
  const call = new RegExp(String.raw`\bsecure\.(?:get|set|remove)\(\s*(?:${[KEY, ...[...keys].map((n) => String.raw`(?:[A-Za-z_]\w*\.)?${n}\b`)].join("|")})`, "g");
  return rest.map((l) => l.replace(new RegExp(BIND, "g"), "").replace(call, "")).some((l) => /tribe\.session/.test(l) || [...keys].some((n) => new RegExp(String.raw`\b${n}\b`).test(l)));
}
const exported = new Set(ts ? code.flatMap((f) => { const out = []; visit(parse(f), (n) => { if (isBinding(n) && ts.getCombinedModifierFlags(n) & ts.ModifierFlags.Export) out.push(n.name.text); }); return out; })
  : code.flatMap((f) => lines(f).flatMap((l) => [...l.matchAll(new RegExp(BIND, "g"))].filter((m) => m[1]).map((m) => m[2]))));
const leaksSession = (f) => (ts ? leaksParsed : leaksByLines)(f, exported);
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
  if (r !== join("src", "platform", "kv.ts") && /@react-native-async-storage/.test(s)) problems.push(`${r}: plain storage outside src/platform/kv.ts`);
  if (leaksSession(f)) problems.push(`${r}: session material outside the secure store`); }
console.log(JSON.stringify({ mobile_lint_ok: problems.length === 0, screens: screens.length, screen_names: [...names], missing_copy: missingCopy, missing_hi: missingHi, session_reader: ts ? "typescript" : "lines", problems }));
process.exit(problems.length ? 1 : 0);
