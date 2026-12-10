// P006 E/G/O (REQ-1505, 1514, 1515, Q-1504): five-state copy, accessibility and typed-client lints for the Expo app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ROOT = join(import.meta.dirname, "..", ".."); const APP = process.env.MOBILE_APP_DIR || join(ROOT, "mobile");
const lint = (dir, script = join(ROOT, "scripts/mobile-lint.mjs")) => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; const r = spawnSync(process.execPath, [script, dir], { encoding: "utf8", env: e }); return { code: r.status, out: r.stdout + r.stderr }; };
const one = (s) => JSON.stringify(String(s).slice(0, 400));
// The lint's JSON line and the session faults it names. A lint that prints no JSON line fails an assertion (a crash is a
// failure of the lint, not a setup error of this file).
const verdict = (r) => {
  let j = null; try { j = JSON.parse(r.out.trim().split("\n").pop()); } catch { /* asserted below */ }
  assert.ok(j && Array.isArray(j.problems), `the lint printed no JSON line: ${one(r.out)}`);
  return { j, flagged: j.problems.filter((p) => /session material outside the secure store/.test(p)).sort() };
};

test("E/G/O the app passes: every screen has all five states' words in en and hi, controls are labelled 48dp Buttons, the API goes through the typed client", () => {
  const r = lint(APP); assert.equal(r.code, 0, one(r.out)); const { j } = verdict(r);
  assert.ok(j.screens >= 4, one(r.out)); assert.equal(j.missing_copy, 0); assert.equal(j.missing_hi, 0);
  assert.equal(readFileSync(join(APP, "src/api/client.gen.ts"), "utf8"), readFileSync(join(ROOT, "packages/contracts/src/client.gen.ts"), "utf8"), "the app's client is the generated contract client");
});

test("E/G/O planted faults fail: a missing state's copy, a missing Hindi string, a raw Pressable, an unlabelled Button, a raw fetch", () => {
  const d = mkdtempSync(join(tmpdir(), "mlint-")); cpSync(join(APP, "app"), join(d, "app"), { recursive: true }); cpSync(join(APP, "src"), join(d, "src"), { recursive: true, filter: (p) => !p.includes("/dist") });
  const hi = JSON.parse(readFileSync(join(d, "src/i18n/hi.json"), "utf8")); delete hi.states.demo.failed; hi.settings.language = undefined; writeFileSync(join(d, "src/i18n/hi.json"), JSON.stringify(hi));
  writeFileSync(join(d, "app/planted.tsx"), 'import { Pressable } from "react-native";\nimport { Button } from "../src/ui/kit";\nexport default function P() { fetch("/api/health"); return <><Pressable /><Button onPress={() => {}} /></>; }\n');
  const r = lint(d); assert.notEqual(r.code, 0); for (const k of ["demo.failed", "settings.language", "planted.tsx: raw Pressable", "planted.tsx: Button without label", "planted.tsx: fetch outside the typed client", "planted.tsx: no StateView"]) assert.match(r.out, new RegExp(k.replace(/[.()]/g, "\\$&")), k);
});

// The planted session files of R3 and F4, also planted together for the G1 tests below.
const R3_PLANT = { ok: 'const KEY = "tribe.session.planted";\nexport async function keep(secure: any, v: string) { await secure.set(KEY, v); await secure.remove(KEY); return secure.get(KEY); }\n',
  literal: 'export const leak = (kv: any, t: string) => kv.setItem("tribe.session.token", t);\n',
  constant: 'const KEY = "tribe.session.token";\nexport const leak = (kv: any, t: string) => kv.setItem(KEY, t);\n',
  mixed: 'export async function both(secure: any, kv: any) { const a = await secure.get("tribe.session.account"); await kv.setItem("tribe.session.token", a); }\n' };
const F4_PLANT = { keys: 'export const SESSION_TOKEN = "tribe.session.token";\nexport const SESSION_TYPED: string = "tribe.session.typed";\n',
  leak: 'import { SESSION_TOKEN } from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv.setItem(SESSION_TOKEN, t);\n',
  alias: 'import { SESSION_TOKEN as K } from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv.setItem(K, t);\n',
  namespace: 'import * as keys from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv.setItem(keys.SESSION_TOKEN, t);\n',
  insecure: 'export const leak = (insecure: any, t: string) => insecure.set("tribe.session.token", t);\n',
  safe: 'import { SESSION_TOKEN, SESSION_TYPED } from "./planted-keys";\nimport * as keys from "./planted-keys";\nexport async function keep(secure: any, v: string) { await secure.set(SESSION_TOKEN, v); await secure.remove(keys.SESSION_TOKEN); return secure.get(SESSION_TYPED); }\n',
  typed: 'const KEY: string = "tribe.session.typed";\nexport async function keep(secure: any, v: string) { await secure.set(KEY, v); }\n' };

// P001-A.SUITE R3 (REQ-1507): session material lives only in the secure store. The rule follows the session keys, so a key
// kept in a constant is fine when it reaches only the secure store, and a key handed to plain storage is caught anywhere.
test("E/G/O planted session faults fail: a session key given to plain storage, as a literal, through a constant, or beside a secure-store call; a key in a constant used only through the secure store passes", () => {
  const d = mkdtempSync(join(tmpdir(), "mlint-")); cpSync(join(APP, "app"), join(d, "app"), { recursive: true }); cpSync(join(APP, "src"), join(d, "src"), { recursive: true, filter: (p) => !p.includes("/dist") });
  for (const [k, s] of Object.entries(R3_PLANT)) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  const r = lint(d); const { flagged } = verdict(r);
  assert.deepEqual(flagged, ["constant", "literal", "mixed"].map((k) => `src/core/planted-${k}.ts: session material outside the secure store`), one(r.out));
});

// P001-A.SUITE F4 (review of 10 Dec): session keys are followed across files. A key constant exported by one file and handed
// to plain storage in another is caught, under any import form; `insecure.` is not the secure store.
test("E/G/O planted session faults across files: an exported key used with plain storage in another file, an aliased or namespace import, and insecure.set are flagged; a typed constant and an imported key used only through the secure store pass", () => {
  const d = mkdtempSync(join(tmpdir(), "mlint-")); cpSync(join(APP, "app"), join(d, "app"), { recursive: true }); cpSync(join(APP, "src"), join(d, "src"), { recursive: true, filter: (p) => !p.includes("/dist") });
  for (const [k, s] of Object.entries(F4_PLANT)) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  const r = lint(d); const { flagged } = verdict(r);
  assert.deepEqual(flagged, ["alias", "insecure", "leak", "namespace"].map((k) => `src/core/planted-${k}.ts: session material outside the secure store`), one(r.out));
});

// P001-A.SUITE G1 (fix check of c556aa8..f9bf2d0): the session rule reads code as code. No pattern spans lines, so a
// side-effect import, an import() call or a string holding from "x" cannot hide the lines after it. With typescript in the
// repo's node_modules the files are parsed; a copy of the lint with no node_modules beside it reads each line on its own.
const G1_PLANT = { sideimport: 'import "./polyfill";\nexport const leak = (kv: any, t: string) => kv.setItem("tribe.session.token", t);\nexport { x } from "./x";\n',
  strfrom: 'import "./setup";\nexport const leak = (kv: any, t: string) => kv.setItem("tribe.session.token", t);\nexport const label = \'copied from "clipboard"\';\n',
  dynimport: 'import { SESSION_TOKEN } from "./planted-keys";\nexport async function leak(kv: any, t: string) {\n  import("./analytics");\n  kv.setItem(SESSION_TOKEN, t);\n}\nexport { other } from "./other";\n',
  template: 'export const leak = (kv: any, id: string, t: string) => kv.setItem(`tribe.session.${id}`, t);\n',
  multiline: 'import {\n  SESSION_TOKEN as T,\n} from "./planted-keys";\nexport async function keep(secure: any, v: string) {\n  await secure.set(T, v);\n}\n' };
const ALL_FLAGGED = ["alias", "constant", "dynimport", "insecure", "leak", "literal", "mixed", "namespace", "sideimport", "strfrom", "template"];
function plantAll() {
  const d = mkdtempSync(join(tmpdir(), "mlint-")); cpSync(join(APP, "app"), join(d, "app"), { recursive: true }); cpSync(join(APP, "src"), join(d, "src"), { recursive: true, filter: (p) => !p.includes("/dist") });
  for (const [k, s] of Object.entries({ ...R3_PLANT, ...F4_PLANT, ...G1_PLANT })) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  return d;
}
const linesCopy = () => { const t = mkdtempSync(join(tmpdir(), "mlint-lines-")); mkdirSync(join(t, "scripts")); copyFileSync(join(ROOT, "scripts/mobile-lint.mjs"), join(t, "scripts/mobile-lint.mjs")); return join(t, "scripts/mobile-lint.mjs"); };
const expected = (ks) => ks.map((k) => `src/core/planted-${k}.ts: session material outside the secure store`);

test("E/G/O G1 the parser flags a leak after a side-effect import, an import() call or a string holding from \"x\", and a key in a template; a multi-line import used only through the secure store passes", () => {
  const r = lint(plantAll()); const { j, flagged } = verdict(r);
  assert.deepEqual(flagged, expected(ALL_FLAGGED), one(r.out)); assert.equal(j.session_reader, "typescript", one(r.out));
});

test("E/G/O G1 without typescript in the repo's node_modules the lint reads each line on its own, with the same verdicts: the app passes and every planted session fault is flagged", () => {
  const script = linesCopy(); const app = lint(APP, script); assert.equal(app.code, 0, one(app.out));
  const r = lint(plantAll(), script); const { j, flagged } = verdict(r);
  assert.deepEqual(flagged, expected(ALL_FLAGGED), one(r.out)); assert.equal(j.session_reader, "lines", one(r.out)); assert.equal(verdict(app).j.session_reader, "lines", one(app.out));
});

// P001-A.SUITE SN1 to SN5 (second fix check): the parser and the line reader give the same verdict on each planted file.
// Keys are followed through re-exports under another name, so a plain barrel is no leak; comments never count; a call or a
// constant wrapped over lines, and `as const`, are read as one statement.
const SN_PLANT = { keys: F4_PLANT.keys,
  nselement: 'import * as keys from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv.setItem(keys["SESSION_TOKEN"], t);\n',
  barrelalias: 'export { SESSION_TOKEN as TOKEN_ALIAS } from "./planted-keys";\n',
  chain: 'import { TOKEN_ALIAS } from "./planted-barrelalias";\nexport const leak = (kv: any, t: string) => kv.setItem(TOKEN_ALIAS, t);\n',
  barreltwice: 'export {\n  TOKEN_ALIAS as TOKEN_TWICE,\n} from "./planted-barrelalias";\n',
  chaintwice: 'import { TOKEN_TWICE } from "./planted-barreltwice";\nexport const leak = (kv: any, t: string) => kv.setItem(TOKEN_TWICE, t);\n',
  localexport: 'const LOCAL_KEY = "tribe.session.local";\nexport { LOCAL_KEY };\n',
  chainlocal: 'import { LOCAL_KEY } from "./planted-localexport";\nexport const leak = (kv: any, t: string) => kv.setItem(LOCAL_KEY, t);\n',
  defaultexport: 'const DEFAULT_KEY = "tribe.session.default";\nexport { DEFAULT_KEY as default };\n',
  multialias: 'import {\n  SESSION_TOKEN as T2,\n} from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv.setItem(T2, t);\n',
  urlstring: 'export const leak = (kv: any, t: string) => { const u = "https://example.org"; kv.setItem("tribe.session.token", t + u); };\n',
  blockthencode: 'export const leak = (kv: any, t: string) => { /* stored below */ kv.setItem("tribe.session.token", t); };\n',
  barrel: 'export { SESSION_TOKEN } from "./planted-keys";\n',
  barrelok: 'import { SESSION_TOKEN } from "./planted-barrel";\nexport const keep = (secure: any, v: string) => secure.set(SESSION_TOKEN, v);\n',
  nselementok: 'import * as keys from "./planted-keys";\nexport const keep = (secure: any, v: string) => secure.set(keys["SESSION_TOKEN"], v);\n',
  asconst: 'const KEY = "tribe.session.extra" as const;\nexport const keep = (secure: any, v: string) => secure.set(KEY, v);\n',
  wrappedcall: 'import { SESSION_TOKEN } from "./planted-keys";\nexport async function keep(secure: any, v: string) {\n  await secure.set(\n    SESSION_TOKEN,\n    v,\n  );\n}\n',
  wrappedconst: 'export const SESSION_LONG_NAME =\n  "tribe.session.pending.long";\nexport const keep = (secure: any, v: string) => secure.set(SESSION_LONG_NAME, v);\n',
  comment: '// SESSION_TOKEN and "tribe.session.token" live only in the secure store\n/* kv.setItem(SESSION_TOKEN, t)\n   is never done */\nexport const nothing = 1;\n' };
const SN_FLAGGED = ["blockthencode", "chain", "chainlocal", "chaintwice", "defaultexport", "multialias", "nselement", "urlstring"];
const copyApp = () => { const d = mkdtempSync(join(tmpdir(), "mlint-")); cpSync(join(APP, "app"), join(d, "app"), { recursive: true }); cpSync(join(APP, "src"), join(d, "src"), { recursive: true, filter: (p) => !p.includes("/dist") }); return d; };

test("E/G/O SN1 to SN4 both readers agree: keys[\"NAME\"], a key re-exported under another name (once or twice, or a local constant exported), an export as default, a multi-line aliased import and code beside a comment are flagged; a plain barrel, as const, a call or constant wrapped over lines and a comment pass", () => {
  const d = copyApp(); for (const [k, s] of Object.entries(SN_PLANT)) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  for (const [script, reader] of [[undefined, "typescript"], [linesCopy(), "lines"]]) {
    const r = lint(d, script); const { j, flagged } = verdict(r);
    assert.deepEqual(flagged, expected(SN_FLAGGED), `${reader}: ${one(r.out)}`); assert.equal(j.session_reader, reader, one(r.out));
  }
});

test("E/G/O SN5 the session rule reads every .ts, .tsx, .js and .jsx file under the app and every .json but package files and lockfiles; node_modules, build output, dot-folders and tests are skipped", () => {
  const d = copyApp(); const leak = 'export const leak = (kv, t) => kv.setItem("tribe.session.token", t);\n';
  const files = { "lib/planted-outside.ts": leak, "constants/planted-outkeys.ts": 'export const OUTSIDE_KEY = "tribe.session.outside";\n',
    "src/core/planted-useoutside.ts": 'import { OUTSIDE_KEY } from "../../constants/planted-outkeys";\nexport const leak = (kv: any, t: string) => kv.setItem(OUTSIDE_KEY, t);\n',
    "src/core/planted-js.js": leak, "src/ui/planted-jsx.jsx": 'export const Leak = ({ kv, t }) => { kv.setItem("tribe.session.token", t); return <div />; };\n',
    "src/core/planted-config.json": '{ "token": "tribe.session.token" }\n',
    "node_modules/x/leak.js": leak, "dist/leak.js": leak, "build/leak.js": leak, "web-build/leak.js": leak, ".expo/leak.ts": leak, "src/core/planted-fake.test.ts": leak,
    "package.json": '{ "name": "x", "config": { "k": "tribe.session.token" } }\n', "package-lock.json": '{ "k": "tribe.session.token" }\n',
    "npm-shrinkwrap.json": '{ "k": "tribe.session.token" }\n', "src/core/planted-lock.json": '{ "k": "tribe.session.token" }\n' };
  for (const [f, s] of Object.entries(files)) { mkdirSync(join(d, f, ".."), { recursive: true }); writeFileSync(join(d, f), s); }
  const want = ["lib/planted-outside.ts", "src/core/planted-config.json", "src/core/planted-js.js", "src/core/planted-useoutside.ts", "src/ui/planted-jsx.jsx"].map((f) => `${f}: session material outside the secure store`);
  for (const [script, reader] of [[undefined, "typescript"], [linesCopy(), "lines"]]) {
    const r = lint(d, script); const { j, flagged } = verdict(r);
    assert.deepEqual(flagged, want, `${reader}: ${one(r.out)}`); assert.equal(j.session_reader, reader, one(r.out));
  }
});

// Version 3 (the defect list of the lint): both readers agree on each case below. Flagged: a key in a backtick string without
// substitutions, a secure-store method other than get, set and remove, another object's set, a key given as a value, and a leak
// after an escaped quote, a URL in single quotes or backticks, a template over two lines, or an import on the same line. Passing:
// a let binding beside one with no value, a key under two `as`, a call wrapped over four comment lines, an unrelated .default,
// a "(" inside a string before an aliased import, a default and an aliased import over lines, a string or an expression that
// only mentions tribe.session (a key is a string that starts with it), a re-export of a name that is not a key, and a comment
// between `const` and a key's name.
const V3_PLANT = { keys: F4_PLANT.keys, defaultexport: SN_PLANT.defaultexport,
  notemplate: 'export const leak = (kv: any, t: string) => kv.setItem(`tribe.session.token`, t);\n',
  othermethod: 'export const leak = (secure: any) => secure.dump("tribe.session.token");\n',
  otherstore: 'export const leak = (d: any, v: string) => d.store.set("tribe.session.token", v);\n',
  keyasvalue: 'import { SESSION_TOKEN } from "./planted-keys";\nexport const leak = (secure: any) => secure.set("app.copy", SESSION_TOKEN);\n',
  escapedquote: 'export const leak = (kv: any, t: string) => { const s = "a \\" // b"; kv.setItem("tribe.session.token", t + s); };\n',
  quotedurls: 'export const leak = (kv: any, t: string) => { const a = \'https://a.example\'; const b = `https://b.example`; kv.setItem("tribe.session.token", t + a + b); };\n',
  multilinetemplate: 'export const leak = (kv: any, t: string) => { const m = `first line\nsee https://example.org`; kv.setItem("tribe.session.token", t + m); };\n',
  importline: 'import "./setup"; export const leak = (kv: any, t: string) => kv.setItem("tribe.session.token", t); export const label = \'copied from "clipboard"\';\n',
  letbinding: 'let pending: string | undefined;\nlet KEY = "tribe.session.let";\nexport const keep = (secure: any, v: string) => secure.set(KEY, v ?? pending);\n',
  doubleas: 'const KEY2 = "tribe.session.extra2" as const as string;\nexport const keep = (secure: any, v: string) => secure.set(KEY2, v);\n',
  wrappedcomments: 'import { SESSION_TOKEN } from "./planted-keys";\nexport async function keep(secure: any, v: string) {\n  await secure.set(\n    // one\n    // two\n    // three\n    // four\n    SESSION_TOKEN,\n    v,\n  );\n}\n',
  defaultuse: 'export const pick = (x: any) => x.default;\n',
  parenstring: 'export const label = "press (";\nimport { SESSION_TOKEN as T3 } from "./planted-keys";\nexport const keep = (secure: any, v: string) => secure.set(T3, v);\n',
  defaultnamed: 'import Keys, {\n  SESSION_TOKEN as T4,\n} from "./planted-keys";\nexport const keep = (secure: any, v: string) => secure.set(T4, v ?? Keys);\n',
  mention: 'export const note = "see the tribe.session keys";\nexport const log = (l: any) => l.info("restored the tribe.session keys");\nexport const other = (tribe: any) => tribe.session;\n',
  blockinbind: 'const/* the key */KEY5 = "tribe.session.block";\nexport const keep = (secure: any, v: string) => secure.set(KEY5, v);\n',
  reexportplain: 'export { pick } from "./planted-defaultuse";\n', usepick: 'import { pick } from "./planted-reexportplain";\nexport const y = pick({});\n' };
const V3_FLAGGED = ["defaultexport", "escapedquote", "importline", "keyasvalue", "multilinetemplate", "notemplate", "othermethod", "otherstore", "quotedurls"];

test("E/G/O V3 both readers agree on the defect list's cases: other keys, stores, methods and argument places, and quotes, comments, wraps, imports and mentions of tribe.session", () => {
  const d = copyApp(); for (const [k, s] of Object.entries(V3_PLANT)) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  for (const [script, reader] of [[undefined, "typescript"], [linesCopy(), "lines"]]) {
    const r = lint(d, script); const { j, flagged } = verdict(r);
    assert.deepEqual(flagged, expected(V3_FLAGGED), `${reader}: ${one(r.out)}`); assert.equal(j.session_reader, reader, one(r.out));
  }
});

// Version 3: a { list ends on its } line, so the import on the next line is read as an import by the line reader too; a list
// whose last name shares the } line keeps that name.
const LIST_PLANT = { keys: F4_PLANT.keys,
  nextimport: 'import {\n  SESSION_TOKEN as T7,\n} from "./planted-keys";\nimport { SESSION_TOKEN as T8 } from "./planted-keys";\nexport const keep = (secure: any, v: string) => { secure.set(T7, v); return secure.get(T8); };\n',
  nextleak: 'import {\n  SESSION_TOKEN as T9,\n} from "./planted-keys";\nimport { SESSION_TOKEN as T10 } from "./planted-keys";\nexport const leak = (kv: any, secure: any, t: string) => { secure.set(T9, t); kv.setItem(T10, t); };\n',
  listend: 'import {\n  F4_X,\n  SESSION_TOKEN as T6 } from "./planted-keys";\nexport const keep = (secure: any, v: string) => secure.set(T6, v ?? F4_X);\n' };

test("E/G/O V3 both readers end a { list on its } line: an aliased import on the next line is an import, and a name on the } line is read", () => {
  const d = copyApp(); for (const [k, s] of Object.entries(LIST_PLANT)) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  for (const [script, reader] of [[undefined, "typescript"], [linesCopy(), "lines"]]) {
    const r = lint(d, script); const { j, flagged } = verdict(r);
    assert.deepEqual(flagged, expected(["nextleak"]), `${reader}: ${one(r.out)}`); assert.equal(j.session_reader, reader, one(r.out));
  }
});

// Version 3: optional chaining on the secure store, and a key checked with `satisfies`, read the same in both readers.
const OPTIONAL_PLANT = { keys: F4_PLANT.keys,
  optionaldot: 'import { SESSION_TOKEN } from "./planted-keys";\nexport const keep = (secure: any, v: string) => secure?.set(SESSION_TOKEN, v);\n',
  optionalcall: 'import { SESSION_TOKEN } from "./planted-keys";\nexport const keep = (d: any) => d.secure.get?.(SESSION_TOKEN);\n',
  satisfiesconst: 'const KEY3 = "tribe.session.checked" satisfies string;\nexport const keep = (secure: any, v: string) => secure.set(KEY3, v);\n',
  optionalleak: 'import { SESSION_TOKEN } from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv?.setItem(SESSION_TOKEN, t);\n' };

test("E/G/O V3 both readers read secure?.set(KEY) and secure.get?.(KEY) as the secure store and a key under satisfies as a key; kv?.setItem(KEY) is flagged", () => {
  const d = copyApp(); for (const [k, s] of Object.entries(OPTIONAL_PLANT)) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  for (const [script, reader] of [[undefined, "typescript"], [linesCopy(), "lines"]]) {
    const r = lint(d, script); const { j, flagged } = verdict(r);
    assert.deepEqual(flagged, expected(["optionalleak"]), `${reader}: ${one(r.out)}`); assert.equal(j.session_reader, reader, one(r.out));
  }
});
