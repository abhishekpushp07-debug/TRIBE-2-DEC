// Tribe 19w-b: the web moderator console. web features/safety/console-logic.js equals mobile console-logic.ts (queue
// rows and ages, the countdown, the 409/404 mapping, keeping the choice after a reload, the action body, the subject
// view, the renew cadence); the screens carry the Expo keys and test IDs; and no policy list is mirrored (D-79):
// actions, reasons, lanes and fields come only from the server's answers.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

const W = join(FRONTEND, "src/features/safety");
const M = join(MOBILE, "src/features/safety");
const w = await import(pathToFileURL(join(W, "console-logic.js")).href);
const m = await import(pathToFileURL(join(M, "console-logic.ts")).href);
const read = (dir, files) => files.map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const WEB = ["console-logic.js", "console-api.js", "moderation-row.jsx", "queues-screen.jsx", "case-screen.jsx", "case-parts.jsx", "case-actions.jsx"];
const ids = (s) => new Set([...s.matchAll(/(?:testID|testId|data-testid)=(?:"([^"]+)"|\{`([^`]+)`\})/g)].map((x) => (x[1] ?? x[2]).replace(/\$\{[^}]+\}/g, "${}")));
const keys = (s) => new Set([...s.matchAll(/["`]((?:safety|profile)\.[\w.]+?)["`]/g)].map((x) => x[1]));
const VOCAB = { reason_codes: ["no_violation", "harassment", "spam"], actions: ["dismiss", "hide_profile", "escalate", "clear_fields"], clearable_fields: ["bio", "display_name"], escalate_lanes: ["L", "S0"] };
// Expo T20 P3b additions that pocket 20w-b mirrors (REQ-20w-5, the queues' legal deadline banner); nothing else.
const LATER = new Set(["moderation-deadline-banner", "safety.legal.queuesBanner"]);
const CASE = { case_id: "case_1", rev: 4, subject: { profile_rev: 7, fields: {} } };

test("queue rows and ages equal mobile (lane order from the server)", () => {
  const q = { queues: { L: { open: 0, oldest_age_s: null, due_within_1h: 0, past_due: 0 }, S0: { open: 3, oldest_age_s: 4000, due_within_1h: 1, past_due: 2 },
    S3: { open: 1, oldest_age_s: 59.9, due_within_1h: 0, past_due: 0 } } };
  assert.deepEqual(w.queueRows(q), m.queueRows(q));
  assert.deepEqual(w.queueRows(q).map((r) => r.lane), ["L", "S0", "S3"]);
  assert.deepEqual(w.queueRows(undefined), []);
  for (const s of [null, undefined, -1, 0, 59, 60, 3599, 3600, 86399, 86400, 900000]) assert.deepEqual(w.age(s), m.age(s), String(s));
  assert.deepEqual(w.age(4000), { n: 1, unit: "h" });
  for (const u of ["s", "m", "h", "d"]) for (const l of ["en", "hi"]) assert.match(strings[`safety.console.age.${u}`][l], /\{n\}/);
  for (const k of ["open", "oldest", "due"]) assert.ok(strings[`safety.console.${k}`].en);
});

test("countdown equals mobile: HH:MM:SS, days, overdue", () => {
  const due = "2026-12-06T12:00:00Z";
  const at = (iso) => Date.parse(iso);
  for (const now of ["2026-12-06T11:59:59Z", "2026-12-06T10:58:03Z", "2026-12-04T09:00:00Z", "2026-12-06T12:00:00Z", "2026-12-06T12:01:05Z", "2026-12-08T13:00:00Z"]) {
    assert.deepEqual(w.countdown(due, at(now)), m.countdown(due, at(now)), now);
  }
  assert.deepEqual(w.countdown(due, at("2026-12-06T10:58:03Z")), { overdue: false, text: "01:01:57" });
  assert.deepEqual(w.countdown(due, at("2026-12-04T09:00:00Z")), { overdue: false, text: "2d 03:00:00" });
  assert.deepEqual(w.countdown(due, at("2026-12-06T12:01:05Z")), { overdue: true, text: "00:01:05" });
});

test("409 and 404 mapping equals mobile", () => {
  for (const [s, c] of [[404], [404, "case_changed"], [409, "case_changed"], [409, "subject_changed"], [409, "restricted_by_policy"], [409, "other"], [422], [500], [0]]) {
    assert.deepEqual(w.actionOutcome(s, c), m.actionOutcome(s, c), `${s} ${c}`);
  }
  assert.equal(w.actionOutcome(409, "subject_changed").key, "safety.console.err.subject_changed");
  assert.equal(w.actionOutcome(404, "anything").kind, "lost");
});

test("a reload keeps the action, reason and note while the server still offers them", () => {
  const prev = { action: "hide_profile", reason: "harassment", lane: null, fields: [], note: "kept note" };
  const cases = [[prev, VOCAB], [prev, { ...VOCAB, reason_codes: ["spam"] }], [prev, { ...VOCAB, actions: ["dismiss"] }], [null, VOCAB], [prev, undefined],
    [{ action: "escalate", reason: "spam", lane: "S9", fields: [], note: "" }, VOCAB], [{ action: "clear_fields", reason: "spam", lane: null, fields: ["bio", "pronouns"], note: "" }, VOCAB]];
  for (const [p, v] of cases) assert.deepEqual(w.keepChoice(p, v), m.keepChoice(p, v));
  assert.deepEqual(w.keepChoice(prev, VOCAB), prev);
  assert.equal(w.keepChoice(prev, { ...VOCAB, reason_codes: ["spam"] }).note, "kept note");
  for (const [ch, n] of [[null, 0], [prev, 0], [prev, 501], [{ ...prev, reason: null }, 0], [{ ...prev, action: "escalate" }, 0], [{ ...prev, action: "clear_fields" }, 0]]) {
    assert.equal(w.ready(ch, n, 500), m.ready(ch, n, 500));
  }
});

test("action body, subject view and renew cadence equal mobile", () => {
  for (const ch of [{ action: "hide_profile", reason: "harassment", lane: null, fields: [], note: "  " }, { action: "escalate", reason: "spam", lane: "S0", fields: [], note: "why" },
    { action: "clear_fields", reason: "spam", lane: null, fields: ["bio"], note: "" }]) assert.deepEqual(w.actionBody(CASE, ch), m.actionBody(CASE, ch));
  assert.deepEqual(w.actionBody(CASE, { action: "dismiss", reason: "no_violation", lane: null, fields: [], note: "" }),
    { action: "dismiss", reason_code: "no_violation", expected_rev: 4, expected_profile_rev: 7 });
  const f = { display_name: "B", bio: "", pronouns: 3, avatar: { asset_id: "a1", read_grant: "g" } };
  assert.deepEqual(w.subjectView(f), m.subjectView(f));
  assert.deepEqual(w.subjectView({ avatar: { asset_id: "a1" } }), m.subjectView({ avatar: { asset_id: "a1" } }));
  const now = Date.parse("2026-12-06T12:00:00Z");
  for (const u of ["2026-12-06T12:10:00Z", "2026-12-06T12:00:05Z", "2026-12-06T11:00:00Z"]) assert.equal(w.renewDelay(u, now), m.renewDelay(u, now));
  assert.equal(w.renewDelay("2026-12-06T12:10:00Z", now), 300_000);
});

test("no mirrored policy lists (D-79): actions, reasons, lanes and fields only from the server", () => {
  const src = read(W, WEB).replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, "");
  const codes = Object.keys(strings).filter((k) => k.startsWith("safety.console.reasonCode.")).map((k) => k.split(".").pop());
  const actions = Object.keys(strings).filter((k) => k.startsWith("safety.console.action.")).map((k) => k.split(".").pop());
  for (const c of codes) assert.doesNotMatch(src, new RegExp(`["'\`]${c}["'\`]`), `reason code ${c} is hard-coded`);
  for (const a of actions.filter((a) => a !== "escalate" && a !== "clear_fields")) assert.doesNotMatch(src, new RegExp(`["'\`]${a}["'\`]`), `action ${a} is hard-coded`);
  for (const l of ["L", "S0", "S1", "S2", "S3"]) assert.doesNotMatch(src, new RegExp(`["'\`]${l}["'\`]`), `lane ${l} is hard-coded`);
  for (const k of ["bio", "display_name", "pronouns"]) assert.doesNotMatch(src, new RegExp(`["'\`]${k}["'\`]`), `field ${k} is hard-coded`);
  const actionsJsx = read(W, ["case-actions.jsx"]);
  for (const v of ["v.actions.map", "v.reason_codes.map", "v.escalate_lanes.map", "v.clearable_fields.map"]) assert.ok(actionsJsx.includes(v), v);
});

test("screens: the Expo keys and test IDs; strings in en and hi with no final punctuation", () => {
  for (const [wf, mf] of [[["moderation-row.jsx"], ["moderation-row.tsx"]], [["queues-screen.jsx"], ["queues-screen.tsx"]], [["case-screen.jsx", "case-parts.jsx", "case-actions.jsx"], ["case-screen.tsx"]]]) {
    const ws = read(W, wf);
    const ms = read(M, mf);
    for (const id of ids(ms)) assert.ok(ids(ws).has(id) || LATER.has(id), `${mf}: test ID ${id}`);
    for (const k of keys(ms)) assert.ok(ws.includes(`"${k}"`) || ws.includes(`\`${k}`) || LATER.has(k), `${mf}: key ${k}`);
  }
  const ks = Object.keys(strings).filter((k) => k.startsWith("safety.console."));
  assert.ok(ks.length >= 60, String(ks.length));
  for (const k of ks) for (const l of ["en", "hi"]) {
    assert.ok(strings[k][l], `${k} ${l}`);
    assert.doesNotMatch(strings[k][l], /[.।]$/, `${k} ${l}`);
  }
});

test("api: the seven routes through the one client, the grant in a header, no fetch", () => {
  const api = read(W, ["console-api.js"]);
  for (const r of ['"/api/v1/safety/staff/me"', '"/api/v1/safety/queues"', '"/api/v1/safety/claims", { method: "POST" }', "/renew`, { method: \"POST\" }",
    "/api/v1/safety/claims/${enc(case_id)}`, { method: \"DELETE\" }", "`/api/v1/safety/cases/${enc(case_id)}`", "/actions`, { method: \"POST\", body: actionBody(c, ch) }",
    'headers: { "x-read-grant": grant }']) assert.ok(api.includes(r), r);
  assert.doesNotMatch(read(W, WEB), /\bfetch\(|localStorage|sessionStorage|indexedDB|caches\./);
  assert.match(read(W, ["case-parts.jsx"]), /onLeave\(\(\) => \{\n\s+for \(const u of live\) URL\.revokeObjectURL\(u\)/);
});
