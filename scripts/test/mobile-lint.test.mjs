// P006 E/G/O (REQ-1505, 1514, 1515, Q-1504): five-state copy, accessibility and typed-client lints for the Expo app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ROOT = join(import.meta.dirname, "..", ".."); const APP = process.env.MOBILE_APP_DIR || join(ROOT, "mobile");
const lint = (dir) => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; const r = spawnSync(process.execPath, [join(ROOT, "scripts/mobile-lint.mjs"), dir], { encoding: "utf8", env: e }); return { code: r.status, out: r.stdout + r.stderr }; };
const one = (s) => JSON.stringify(String(s).slice(0, 400));

test("E/G/O the app passes: every screen has all five states' words in en and hi, controls are labelled 48dp Buttons, the API goes through the typed client", () => {
  const r = lint(APP); assert.equal(r.code, 0, one(r.out)); const j = JSON.parse(r.out.trim().split("\n").pop());
  assert.ok(j.screens >= 4, one(r.out)); assert.equal(j.missing_copy, 0); assert.equal(j.missing_hi, 0);
  assert.equal(readFileSync(join(APP, "src/api/client.gen.ts"), "utf8"), readFileSync(join(ROOT, "packages/contracts/src/client.gen.ts"), "utf8"), "the app's client is the generated contract client");
});

test("E/G/O planted faults fail: a missing state's copy, a missing Hindi string, a raw Pressable, an unlabelled Button, a raw fetch", () => {
  const d = mkdtempSync(join(tmpdir(), "mlint-")); cpSync(join(APP, "app"), join(d, "app"), { recursive: true }); cpSync(join(APP, "src"), join(d, "src"), { recursive: true, filter: (p) => !p.includes("/dist") });
  const hi = JSON.parse(readFileSync(join(d, "src/i18n/hi.json"), "utf8")); delete hi.states.demo.failed; hi.settings.language = undefined; writeFileSync(join(d, "src/i18n/hi.json"), JSON.stringify(hi));
  writeFileSync(join(d, "app/planted.tsx"), 'import { Pressable } from "react-native";\nimport { Button } from "../src/ui/kit";\nexport default function P() { fetch("/api/health"); return <><Pressable /><Button onPress={() => {}} /></>; }\n');
  const r = lint(d); assert.notEqual(r.code, 0); for (const k of ["demo.failed", "settings.language", "planted.tsx: raw Pressable", "planted.tsx: Button without label", "planted.tsx: fetch outside the typed client", "planted.tsx: no StateView"]) assert.match(r.out, new RegExp(k.replace(/[.()]/g, "\\$&")), k);
});

// P001-A.SUITE R3 (REQ-1507): session material lives only in the secure store. The rule follows the session keys, so a key
// kept in a constant is fine when it reaches only the secure store, and a key handed to plain storage is caught anywhere.
test("E/G/O planted session faults fail: a session key given to plain storage, as a literal, through a constant, or beside a secure-store call; a key in a constant used only through the secure store passes", () => {
  const d = mkdtempSync(join(tmpdir(), "mlint-")); cpSync(join(APP, "app"), join(d, "app"), { recursive: true }); cpSync(join(APP, "src"), join(d, "src"), { recursive: true, filter: (p) => !p.includes("/dist") });
  const plant = { ok: 'const KEY = "tribe.session.planted";\nexport async function keep(secure: any, v: string) { await secure.set(KEY, v); await secure.remove(KEY); return secure.get(KEY); }\n',
    literal: 'export const leak = (kv: any, t: string) => kv.setItem("tribe.session.token", t);\n',
    constant: 'const KEY = "tribe.session.token";\nexport const leak = (kv: any, t: string) => kv.setItem(KEY, t);\n',
    mixed: 'export async function both(secure: any, kv: any) { const a = await secure.get("tribe.session.account"); await kv.setItem("tribe.session.token", a); }\n' };
  for (const [k, s] of Object.entries(plant)) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  const r = lint(d); const j = JSON.parse(r.out.trim().split("\n").pop()); const flagged = j.problems.filter((p) => /session material outside the secure store/.test(p));
  assert.deepEqual(flagged.sort(), ["constant", "literal", "mixed"].map((k) => `src/core/planted-${k}.ts: session material outside the secure store`), one(r.out));
});

// P001-A.SUITE F4 (review of 10 Dec): session keys are followed across files. A key constant exported by one file and handed
// to plain storage in another is caught, under any import form; `insecure.` is not the secure store.
test("E/G/O planted session faults across files: an exported key used with plain storage in another file, an aliased or namespace import, and insecure.set are flagged; a typed constant and an imported key used only through the secure store pass", () => {
  const d = mkdtempSync(join(tmpdir(), "mlint-")); cpSync(join(APP, "app"), join(d, "app"), { recursive: true }); cpSync(join(APP, "src"), join(d, "src"), { recursive: true, filter: (p) => !p.includes("/dist") });
  const plant = { keys: 'export const SESSION_TOKEN = "tribe.session.token";\nexport const SESSION_TYPED: string = "tribe.session.typed";\n',
    leak: 'import { SESSION_TOKEN } from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv.setItem(SESSION_TOKEN, t);\n',
    alias: 'import { SESSION_TOKEN as K } from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv.setItem(K, t);\n',
    namespace: 'import * as keys from "./planted-keys";\nexport const leak = (kv: any, t: string) => kv.setItem(keys.SESSION_TOKEN, t);\n',
    insecure: 'export const leak = (insecure: any, t: string) => insecure.set("tribe.session.token", t);\n',
    safe: 'import { SESSION_TOKEN, SESSION_TYPED } from "./planted-keys";\nimport * as keys from "./planted-keys";\nexport async function keep(secure: any, v: string) { await secure.set(SESSION_TOKEN, v); await secure.remove(keys.SESSION_TOKEN); return secure.get(SESSION_TYPED); }\n',
    typed: 'const KEY: string = "tribe.session.typed";\nexport async function keep(secure: any, v: string) { await secure.set(KEY, v); }\n' };
  for (const [k, s] of Object.entries(plant)) writeFileSync(join(d, "src", "core", `planted-${k}.ts`), s);
  const r = lint(d); const j = JSON.parse(r.out.trim().split("\n").pop()); const flagged = j.problems.filter((p) => /session material outside the secure store/.test(p));
  assert.deepEqual(flagged.sort(), ["alias", "insecure", "leak", "namespace"].map((k) => `src/core/planted-${k}.ts: session material outside the secure store`), one(r.out));
});
