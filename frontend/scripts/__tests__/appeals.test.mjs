// Tribe 20w-a: web features/safety/appeal-logic.js equals mobile appeal-logic.ts; IST formatting whatever the zone;
// the 1,000 counter; the Idempotency-Key kept across a retry after a timeout, a 5xx or an in-flight 409 (and a fresh
// one otherwise), end to end through the one web client with a mocked fetch; the 409 mapping; and the Expo keys and
// test IDs on the notices page and the inline Profile notice.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

// Both apps import extensionless (webpack and Metro resolve them); in Node a tiny resolve hook tries .js, then .ts.
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) {
    if (!/^\\.{1,2}\\//.test(s) || /\\.\\w+$/.test(s)) throw e;
    try { return await next(s + ".js", c); } catch { return next(s + ".ts", c); } } }`));

const W = join(FRONTEND, "src/features/safety");
const M = join(MOBILE, "src/features/safety");
const imp = (p) => import(pathToFileURL(p).href);
const w = await imp(join(W, "appeal-logic.js"));
const m = await imp(join(M, "appeal-logic.ts"));
const read = (dir, files) => files.map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const ids = (s) => new Set([...s.matchAll(/(?:testID|testId|data-testid)=(?:"([^"]+)"|\{`([^`]+)`\})/g)].map((x) => (x[1] ?? x[2]).replace(/\$\{[^}]+\}/g, "${}")));
const keys = (s) => new Set([...s.matchAll(/["`]((?:safety|profile)\.[\w.]+?)["`]/g)].map((x) => x[1]));

test("IST dates equal mobile and do not depend on the browser's zone", () => {
  const iso = "2026-12-06T20:00:00Z"; // 7 Dec 2026, 01:30 IST
  const before = process.env.TZ;
  const out = [];
  for (const tz of ["UTC", "America/New_York", "Asia/Tokyo"]) {
    process.env.TZ = tz;
    out.push([w.istDate(iso, "en-IN"), w.istDate(iso, "en-IN", true), w.istDate(iso, "hi-IN", true), w.appealBy("2026-12-20T20:00:00Z", "en-IN")]);
    for (const l of ["en-IN", "hi-IN"]) for (const wt of [false, true]) assert.equal(w.istDate(iso, l, wt), m.istDate(iso, l, wt));
  }
  process.env.TZ = before;
  assert.deepEqual(out[1], out[0]);
  assert.deepEqual(out[2], out[0]);
  assert.equal(out[0][0], "7 Dec 2026");
  assert.match(out[0][1], /^7 Dec 2026, 1:30\sam$/i);
  assert.match(out[0][3], /^21 Dec 2026, 1:29\sam$/i); // one millisecond before the window ends, in IST
  for (const bad of [null, "", "x"]) assert.equal(w.istDate(bad, "en-IN"), m.istDate(bad, "en-IN"));
});

test("window, notice view, inline notice and merge equal mobile", () => {
  const now = Date.parse("2026-12-10T00:00:00Z");
  for (const e of ["2026-12-20T20:00:00Z", "2026-12-10T00:59:59Z", "2026-12-09T00:00:00Z", "x"]) assert.deepEqual(w.windowLeft(e, now), m.windowLeft(e, now));
  assert.deepEqual(w.windowLeft("2026-12-20T20:00:00Z", now), { days: 10, hours: 20 });
  const base = { decision_id: "d1", action: "hide_profile", reason_code: "harassment", decided_at: "2026-12-06T20:00:00Z", appeal_window_ends_at: "2026-12-20T20:00:00Z" };
  const notices = [{ ...base, appeal: null }, { ...base, decision_id: "d2", appeal_window_ends_at: "2026-12-01T00:00:00Z", appeal: null },
    ...["submitted", "in_review", "upheld", "reversed"].map((st, i) => ({ ...base, decision_id: `a${i}`, appeal: { appeal_id: "x", status: st, submitted_at: "2026-12-07T00:00:00Z", in_review_at: i ? "2026-12-08T00:00:00Z" : null, decided_at: i > 1 ? "2026-12-09T00:00:00Z" : null } }))];
  for (const n of notices) assert.deepEqual(w.noticeView(n, now), m.noticeView(n, now));
  for (const set of [notices, notices.slice(1, 2), notices.slice(4), []]) assert.equal(w.hasActiveNotice(set, now), m.hasActiveNotice(set, now));
  assert.equal(w.hasActiveNotice(notices.slice(4), now), false); // decided appeals only: no inline notice
  assert.deepEqual(w.mergeNotices([notices.slice(0, 2), notices.slice(1, 3)]), m.mergeNotices([notices.slice(0, 2), notices.slice(1, 3)]));
  assert.deepEqual(w.STATUS_KEY, m.STATUS_KEY);
});

test("statement counter: 1,000 code points, NFC, trimmed, as the server counts", () => {
  assert.equal(w.STATEMENT_MAX, 1000);
  assert.equal(w.STATEMENT_MAX, m.STATEMENT_MAX);
  for (const v of ["", "  a  ", "e\u0301", "😀".repeat(1000), "a".repeat(1001), "न".repeat(999)]) assert.equal(w.statementLength(v), m.statementLength(v));
  assert.equal(w.statementLength(` ${"😀".repeat(1000)} `), 1000);
  assert.equal(w.statementLength("a".repeat(1001)), 1001);
});

test("409 and retry mapping equals mobile; window closed has the Expo copy", () => {
  for (const [ok, s, c] of [[true, 201], [false, 409, "appeal_window_closed"], [false, 409, "idempotency_in_progress"], [false, 409, "appeal_exists"], [false, 0], [false, 408], [false, 500],
    [false, 503, "overloaded"], [false, 404], [false, 422], [false, 429], [false, 403]]) assert.deepEqual(w.appealResult(ok, s, c), m.appealResult(ok, s, c), `${s} ${c}`);
  assert.deepEqual(w.appealResult(false, 409, "appeal_window_closed"), { kind: "closed", key: "safety.notices.err.closed" });
  assert.equal(strings["safety.notices.err.closed"].en, "The 14-day appeal window has closed, so this decision can no longer be appealed");
  for (const [s, c] of [[0], [408], [502], [409, "idempotency_in_progress"]]) assert.equal(w.appealResult(false, s, c).kind, "retry");
});

test("nextKey: the same key after a retryable answer, a fresh one otherwise (equals mobile)", () => {
  let n = 0;
  const fresh = () => `k${++n}`;
  const seq = [null, { kind: "retry" }, { kind: "done" }, { kind: "closed" }, { kind: "failed" }];
  for (const cur of [null, "k0"]) for (const last of seq) {
    n = 0;
    const a = w.nextKey(cur, last, fresh);
    n = 0;
    assert.equal(a, m.nextKey(cur, last, fresh));
  }
  assert.equal(w.nextKey("k0", { kind: "retry" }, fresh), "k0");
  assert.notEqual(w.nextKey("k0", { kind: "failed" }, fresh), "k0");
});

test("end to end: a timeout, then Try sending again, sends the same Idempotency-Key; a 422 then gets a new one", async () => {
  process.env.REACT_APP_BACKEND_URL = "https://api.invalid";
  const seen = [];
  let phase = "network"; // tap 1: every attempt (the client's own T11 retries too) times out; then 201; then 422
  globalThis.fetch = async (url, init = {}) => {
    seen.push(init.headers?.["idempotency-key"] ?? null);
    const a = phase;
    if (a === "network") throw new TypeError("Failed to fetch"); // the request may have landed: a timeout or lost connection
    const body = a === 201 ? { appeal_id: "ap1", status: "submitted", submitted_at: "2026-12-07T00:00:00Z", in_review_at: null, decided_at: null } : { title: "x", status: a };
    return new Response(JSON.stringify(body), { status: a, headers: { "content-type": a === 201 ? "application/json" : "application/problem+json" } });
  };
  const { newIdempotencyKey } = await imp(join(FRONTEND, "src/features/auth/retry.js"));
  const session = await imp(join(FRONTEND, "src/features/auth/session.js"));
  const api = await imp(join(W, "appeal-api.js"));
  session.establish({ account: { id: "acc_b" }, csrf_token: "c" });
  let key = null;
  let last = null;
  const tap = async () => { // the AppealForm submit, exactly
    key = w.nextKey(key, last, () => newIdempotencyKey());
    const r = await api.submitAppeal("d1", "Please look again", key);
    last = w.appealResult(r.ok, r.ok ? 201 : r.problem.status, r.ok ? undefined : r.problem.code);
    return last;
  };
  assert.equal((await tap()).kind, "retry");
  const n1 = seen.length;
  phase = 201;
  assert.equal((await tap()).kind, "done");
  assert.ok(n1 >= 1 && seen.length === n1 + 1, `${n1} attempts, then one`);
  assert.ok(seen[0] && seen.every((k) => k === seen[0]), "every attempt and the retry tap carry the same key");
  phase = 422;
  last = { kind: "failed" }; // a later, different attempt (after a 422 the member edits and sends again)
  assert.equal((await tap()).kind, "failed");
  assert.notEqual(seen.at(-1), seen[0]);
});

test("pages: the Expo keys and test IDs; strings in en and hi with no final punctuation", () => {
  for (const [wf, mf] of [["notices-screen.jsx", "notices-screen.tsx"], ["notice-inline.jsx", "notice-inline.tsx"]]) {
    const ws = read(W, [wf]);
    const ms = read(M, [mf]);
    for (const id of ids(ms)) assert.ok(ids(ws).has(id), `${mf}: test ID ${id}`);
    for (const k of keys(ms)) assert.ok(ws.includes(`"${k}"`) || ws.includes(`\`${k}`), `${mf}: key ${k}`);
  }
  assert.match(read(join(FRONTEND, "src/features/relationships"), ["rows.jsx"]), /label: "safety\.notices\.title", to: "\/account-notices", testId: "profile-account-notices-row"/);
  assert.match(read(join(FRONTEND, "src/pages"), ["profile.jsx"]), /<NoticeInline \/><ProfileRows \/>/);
  const ks = Object.keys(strings).filter((k) => k.startsWith("safety.notices."));
  assert.ok(ks.length >= 28, String(ks.length));
  for (const k of ks) for (const l of ["en", "hi"]) {
    assert.ok(strings[k][l], `${k} ${l}`);
    assert.doesNotMatch(strings[k][l], /[.।]$/, `${k} ${l}`);
  }
  const api = read(W, ["appeal-api.js"]);
  assert.ok(api.includes('body: { decision_id: decisionId, statement }, idempotencyKey: key'));
  assert.doesNotMatch(read(W, ["appeal-api.js", "notices-screen.jsx", "notice-inline.jsx"]), /\bfetch\(|localStorage|sessionStorage/);
});
