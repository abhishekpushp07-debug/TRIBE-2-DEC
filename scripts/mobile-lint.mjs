// P006 E/G/H/O (REQ-1505, 1507, 1514, 1515, Q-1504): lints for the Expo app.
//   every screen in app/ renders a StateView; each screen name it uses has all five states (title and body) in en and hi;
//   every en string exists in hi; controls are kit Buttons with a label (no raw Pressable/Touchable outside the kit);
//   network calls only through the generated contract client; plain storage only in src/platform/kv.ts.
//   node scripts/mobile-lint.mjs <app dir>
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const dir = process.argv[2]; const STATES = ["loading", "empty", "ready", "failed", "access_changed"];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return f === "node_modules" || f === "dist" ? [] : statSync(p).isDirectory() ? walk(p) : /\.(tsx?|json)$/.test(f) ? [p] : []; });
const en = JSON.parse(readFileSync(join(dir, "src/i18n/en.json"), "utf8")), hi = JSON.parse(readFileSync(join(dir, "src/i18n/hi.json"), "utf8"));
const at = (o, k) => k.split(".").reduce((x, p) => (x && typeof x === "object" ? x[p] : undefined), o);
const leaves = (o, pre = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? leaves(v, `${pre}${k}.`) : [`${pre}${k}`]));
const problems = []; let missingCopy = 0, missingHi = 0; const names = new Set();
// P001-A.SUITE R3, F4: a session key is a "tribe.session…" literal or a constant bound to one, in any code file; an
// exported constant is a key in every file, also under an alias or as namespace.NAME. Each use must be the key of a
// secure-store call (`insecure.` is not one); anything left after removing bindings, imports and those calls is a leak.
const KEY = String.raw`["'\x60]tribe\.session[^"'\x60]*["'\x60]`, BIND = String.raw`\b(export\s+)?(?:const|let|var)\s+([A-Za-z_]\w*)\s*(?::[^=;]+)?=\s*${KEY}`;
const code = [...walk(join(dir, "app")), ...walk(join(dir, "src"))].filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f));
const exported = new Set(code.flatMap((f) => [...readFileSync(f, "utf8").matchAll(new RegExp(BIND, "g"))].filter((m) => m[1]).map((m) => m[2])));
function leaksSession(s) {
  const keys = new Set([...s.matchAll(new RegExp(BIND, "g"))].map((m) => m[2]));
  for (const n of exported) { keys.add(n); for (const m of s.matchAll(new RegExp(String.raw`\b${n}\s+as\s+([A-Za-z_]\w*)`, "g"))) keys.add(m[1]); }
  const call = new RegExp(String.raw`\bsecure\.(?:get|set|remove)\(\s*(?:${[KEY, ...[...keys].map((n) => String.raw`(?:[A-Za-z_]\w*\.)?${n}\b`)].join("|")})`, "g");
  const rest = s.replace(new RegExp(BIND, "g"), "").replace(/^\s*import\b[\s\S]*?\bfrom\s*["'][^"']*["'];?/gm, "").replace(call, "");
  return /tribe\.session/.test(rest) || [...keys].some((n) => new RegExp(String.raw`\b${n}\b`).test(rest));
}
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
  if (leaksSession(s)) problems.push(`${r}: session material outside the secure store`); }
console.log(JSON.stringify({ mobile_lint_ok: problems.length === 0, screens: screens.length, screen_names: [...names], missing_copy: missingCopy, missing_hi: missingHi, problems }));
process.exit(problems.length ? 1 : 0);
