// Tribe 18w-b: web features/account/logic.js equals mobile logic.ts; every deletion string exists in en and hi with no
// final "." or "।"; each web screen has the Expo screen's string keys and test IDs; and REQ-18w-5: a 401 once erasing
// has started (refresh refused too) signs this browser out through the existing T9-R1 path, which drops the deletion
// status and every per-account value, and sends no DELETE. fetch is mocked; nothing reaches a server.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

// The app's own imports are extensionless (webpack resolves them); in Node a tiny resolve hook adds ".js".
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (/^\\.{1,2}\\//.test(s) && !/\\.\\w+$/.test(s)) return next(s + ".js", c); throw e; } }`));

const W = join(FRONTEND, "src/features/account");
const M = join(MOBILE, "src/features/account");
const imp = (p) => import(pathToFileURL(p).href);
const w = await imp(join(W, "logic.js"));
const m = await imp(join(M, "logic.ts"));
const read = (dir, files) => files.map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const ids = (s) => new Set([...s.matchAll(/(?:testID|testId|data-testid)=(?:"([^"]+)"|\{`([^`]+)`\})/g)].map((x) => (x[1] ?? x[2]).replace(/\$\{[^}]+\}/g, "${}")));
const keys = (s) => new Set([...s.matchAll(/["`]((?:account|auth|profile)\.[\w.]+)["`]/g)].map((x) => x[1]));

test("logic equals mobile", () => {
  for (const d of [null, undefined, { state: "none" }, { state: "pending" }, { state: "cancelled" }, { state: "erasing" }]) for (const c of [true, false]) assert.equal(w.stepFor(d, c), m.stepFor(d, c));
  const ps = [{ status: 0 }, { status: 409 }, { status: 409, state: "pending" }, { status: 409, state: "erasing" }, { status: 429 }, { status: 400 },
    { status: 422, reason: "code_wrong" }, { status: 422, reason: "code_expired" }, { status: 403 }, { status: 500 }];
  for (const op of ["code", "request", "cancel"]) for (const p of ps) assert.equal(w.deletionMessageKey(op, p), m.deletionMessageKey(op, p), `${op} ${JSON.stringify(p)}`);
  for (const iso of [null, "x", "2027-01-15T10:00:00Z"]) for (const l of ["en-IN", "hi-IN"]) assert.equal(w.dueDate(iso, l), m.dueDate(iso, l));
  for (const [iso, now] of [[null, 1], ["x", 1], ["2027-01-15T10:00:00Z", Date.parse("2027-01-15T09:00:00Z")], ["2027-01-15T10:00:00Z", Date.parse("2027-01-16T00:00:00Z")]]) assert.equal(w.closedNote(iso, now), m.closedNote(iso, now));
  for (const v of ["", "12 34 56", "1234567", "a1b2"]) assert.equal(w.digits(v), m.digits(v));
  assert.deepEqual(w.DELETED, m.DELETED);
  assert.deepEqual(w.KEPT, m.KEPT);
});

test("strings: en and hi, no final punctuation", () => {
  const ks = Object.keys(strings).filter((k) => k.startsWith("account.delete") || k === "account.closed");
  assert.ok(ks.length >= 29, `${ks.length}`);
  for (const k of ks) for (const l of ["en", "hi"]) {
    assert.ok(strings[k][l], `${k} ${l}`);
    assert.doesNotMatch(strings[k][l], /[.।]$/, `${k} ${l}`);
  }
});

test("screens: the Expo string keys and test IDs", () => {
  for (const [wf, mf] of [[["delete-screen.jsx", "code-step.jsx", "logic.js"], ["delete-screen.tsx", "logic.ts"]], [["banner.jsx"], ["banner.tsx"]], [["closed-note.jsx"], ["closed-note.tsx"]]]) {
    const ws = read(W, wf);
    const ms = read(M, mf);
    for (const id of ids(ms)) assert.ok(ids(ws).has(id), `${mf}: test ID ${id}`);
    for (const k of keys(ms)) assert.ok(keys(ws).has(k), `${mf}: key ${k}`);
  }
  const row = readFileSync(join(FRONTEND, "src/features/relationships/rows.jsx"), "utf8");
  assert.match(row, /flag: "identity\.erasure", label: "account\.delete", to: "\/delete-account", testId: "profile-delete-account-row"/);
});

test("api: same routes and bodies as mobile", () => {
  const ws = read(W, ["api.js"]);
  for (const s of ['authed("/api/v1/account/deletion")', 'authed("/api/v1/account/deletion/code", { method: "POST" })',
    'body: code ? { code } : {}', "`/api/v1/account/deletion?rev=${rev}`, { method: \"DELETE\" }"]) assert.ok(ws.includes(s), s);
  assert.doesNotMatch(read(W, ["api.js", "store.js", "banner.jsx", "delete-screen.jsx", "code-step.jsx"]), /\bfetch\(/);
});

test("REQ-18w-5: a 401 after erasing starts signs out through the T9-R1 path, clears state, sends no DELETE", async () => {
  process.env.REACT_APP_BACKEND_URL = "https://api.invalid";
  const sent = [];
  globalThis.fetch = async (url, init = {}) => {
    sent.push(`${init.method ?? "GET"} ${new URL(url).pathname}`);
    return new Response(JSON.stringify({ title: "Sign in again", status: 401 }), { status: 401, headers: { "content-type": "application/problem+json" } });
  };
  const React = (await import("react")).default;
  const { renderToString } = await import("react-dom/server");
  const session = await imp(join(FRONTEND, "src/features/auth/session.js"));
  const store = await imp(join(W, "store.js"));
  const left = [];
  session.onLeave(() => left.push("per-account values dropped (object URLs, caches)"));
  const view = () => renderToString(React.createElement(function Probe() {
    const a = session.useAuth();
    const d = store.useDeletion(); // effects never run in renderToString: this only reads the shared status
    return React.createElement("i", null, JSON.stringify({ auth: a.status, account: a.account?.id ?? null, deletion: d.data?.state ?? null }));
  })).replace(/<\/?i>/g, "").replace(/&quot;/g, '"');

  session.establish({ account: { id: "acc_test" }, csrf_token: "c" });
  store.settle("acc_test", { state: "pending", effective_at: "2027-01-15T10:00:00Z", rev: 3 });
  assert.deepEqual(JSON.parse(view()), { auth: "signed_in", account: "acc_test", deletion: "pending" });
  await store.load("acc_test"); // the erase began: every session revoked, so the status read is 401 and so is the refresh
  assert.deepEqual(JSON.parse(view()), { auth: "signed_out", account: null, deletion: null });
  assert.equal(left.length, 1);
  assert.deepEqual(sent, ["GET /api/v1/account/deletion", "POST /api/v1/auth/refresh"]);
  assert.ok(!sent.some((s) => s.startsWith("DELETE")));
});
