// Tribe 18w-a parity: web features/relationships/logic.js equals mobile logic.ts on every case; every block and mute
// string exists in en and hi with no final "." or "।"; each web screen uses the same string keys and the same test IDs
// as its Expo screen; the web client calls the same routes with the same bodies.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

const W = join(FRONTEND, "src/features/relationships");
const M = join(MOBILE, "src/features/relationships");
const w = await import(pathToFileURL(join(W, "logic.js")).href);
const m = await import(pathToFileURL(join(M, "logic.ts")).href);
const read = (dir, files) => files.map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const ids = (src) => new Set([...src.matchAll(/(?:testID|testId|data-testid)=(?:"([^"]+)"|\{`([^`]+)`\})/g)].map((x) => x[1] ?? x[2]));
const keysOf = (src) => new Set([...src.matchAll(/["`]((?:relationships|profile)\.[\w.]+?)["`]/g)].map((x) => x[1]));
const dynKeys = (src) => new Set([...src.matchAll(/t\(`(relationships\.[\w.]+)\.\$\{/g)].map((x) => x[1]));

test("logic equals mobile", () => {
  assert.deepEqual(w.DURATIONS, [...m.DURATIONS]);
  for (const r of [{ ok: true, data: {} }, ...[0, 401, 404, 409, 500, 503].map((s) => ({ ok: false, problem: { status: s } }))]) assert.equal(w.cardState(r), m.cardState(r));
  for (const op of ["block", "unblock"]) for (const s of [undefined, 0, 404, 409, 500]) assert.equal(w.blockMessageKey(op, s), m.blockMessageKey(op, s));
  for (const s of [null, 0, 1, 59, 60, 61, 3599, 3600, 3601, 86399, 86400, 86401, 604800, 2592000]) assert.deepEqual(w.timeLeft(s), m.timeLeft(s));
  const pages = [[{ handle: "a" }, { handle: "b" }], [{ handle: "b" }, { handle: "c" }], [{ handle: "d" }]];
  for (const removed of [new Set(), new Set(["b"]), new Set(["a", "d"])]) assert.deepEqual(w.mergePages(pages, removed), m.mergePages(pages, removed));
});

test("strings: en and hi, no final punctuation", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("relationships."));
  assert.ok(keys.length >= 39, `relationships keys: ${keys.length}`);
  for (const k of keys) for (const l of ["en", "hi"]) {
    assert.ok(strings[k][l], `${k} ${l}`);
    assert.doesNotMatch(strings[k][l], /[.।]$/, `${k} ${l}`);
  }
});

test("screens use the Expo keys and test IDs", () => {
  const pairs = [
    [["card-screen.jsx", "card-menu.jsx", "member-card.jsx"], ["card-screen.tsx"]],
    [["blocked-screen.jsx", "list-parts.jsx"], ["blocked-screen.tsx"]],
    [["muted-screen.jsx", "list-parts.jsx"], ["muted-screen.tsx"]],
    [["rows.jsx"], ["blocked-row.tsx"]],
  ];
  for (const [wf, mf] of pairs) {
    const ws = read(W, wf);
    const ms = read(M, mf);
    const wIds = ids(ws.replaceAll("${id}", wf[0].startsWith("blocked") ? "blocked-accounts" : "muted-accounts"));
    for (const id of ids(ms)) {
      if (id.includes("delete-account")) continue; // Delete account is pocket 18w-b
      const pattern = id.replace(/\$\{[^}]+\}/g, "${");
      assert.ok([...wIds].some((x) => x.replace(/\$\{[^}]+\}/g, "${") === pattern), `${mf}: test ID ${id}`);
    }
    for (const k of [...keysOf(ms), ...dynKeys(ms)]) {
      if (k.startsWith("account.")) continue;
      assert.ok(keysOf(ws).has(k) || dynKeys(ws).has(k) || ws.includes(`"${k}"`) || ws.includes(k), `${mf}: key ${k}`);
    }
  }
});

test("api: same routes and bodies as mobile", () => {
  const ws = read(W, ["api.js"]);
  const ms = read(M, ["api.ts"]);
  const routes = (s) => [...s.matchAll(/["`](\/api\/v1\/[^"`?$]+)/g)].map((x) => x[1]).sort();
  assert.deepEqual(routes(ws), routes(ms));
  for (const body of ["body: { handle }", "body: { handle, duration }", 'method: "DELETE"']) assert.ok(ws.includes(body), body);
  assert.doesNotMatch(read(W, ["api.js", "card-screen.jsx", "card-menu.jsx", "blocked-screen.jsx", "muted-screen.jsx", "use-pages.js"]), /\bfetch\(/);
});
