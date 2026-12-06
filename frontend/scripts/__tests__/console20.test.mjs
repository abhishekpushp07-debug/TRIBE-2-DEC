// Tribe 20w-b: the console updates. web legal-logic.js and the T20 parts of console-logic.js / appeal-logic.js equal
// mobile (the 50%/80% thresholds, the queues banner from the server flag, the instructed action only, the note count,
// the appeal 409/404 mapping, keeping the choice, the decision body, the lane A route); the reporter notes and the
// legal reference are read only on a tap and held in component state only; the pages carry the Expo keys and IDs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) {
    if (!/^\\.{1,2}\\//.test(s) || /\\.\\w+$/.test(s)) throw e;
    try { return await next(s + ".js", c); } catch { return next(s + ".ts", c); } } }`));

const W = join(FRONTEND, "src/features/safety");
const M = join(MOBILE, "src/features/safety");
const imp = (dir, f) => import(pathToFileURL(join(dir, f)).href);
const [wl, ml, wa, ma, wc, mc] = await Promise.all([imp(W, "legal-logic.js"), imp(M, "legal-logic.ts"), imp(W, "appeal-logic.js"), imp(M, "appeal-logic.ts"),
  imp(W, "console-logic.js"), imp(M, "console-logic.ts")]);
const read = (dir, files) => files.map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const ids = (s) => new Set([...s.matchAll(/(?:testID|testId|data-testid)=(?:"([^"]+)"|\{`([^`]+)`\})/g)].map((x) => (x[1] ?? x[2]).replace(/\$\{[^}]+\}/g, "${}")));
const keys = (s) => new Set([...s.matchAll(/["`]((?:safety|profile)\.[\w.]+?)["`]/g)].map((x) => x[1]));

test("legal banners: 50% and 80% of received -> due, equal to mobile", () => {
  const start = "2026-12-06T00:00:00Z";
  const due = "2026-12-06T10:00:00Z"; // a 10 h clock
  const at = (h) => Date.parse(start) + h * 3_600_000;
  for (const h of [0, 4.99, 5, 7.99, 8, 9.5, 10, 12]) assert.equal(wl.escalation(start, due, at(h)), ml.escalation(start, due, at(h)), String(h));
  assert.deepEqual([4.99, 5, 7.99, 8].map((h) => wl.escalation(start, due, at(h))), [null, "p50", "p50", "p80"]);
  for (const [s, e, n] of [["x", due, at(9)], [start, "x", at(9)], [due, start, at(0)], [due, start, at(20)]]) assert.equal(wl.escalation(s, e, n), ml.escalation(s, e, n));
});

test("queues banner only from the server's escalated_p80 on L or S0 (equal to mobile)", () => {
  const q = (lane, n) => ({ [lane]: { open: 1, oldest_age_s: 1, due_within_1h: 0, past_due: 0, escalated_p50: 3, escalated_p80: n } });
  for (const v of [undefined, {}, q("L", 0), q("L", 1), q("S0", 2), q("S1", 5), q("A", 9), { ...q("L", 0), ...q("S0", 0) }]) assert.equal(wl.queuesBanner(v), ml.queuesBanner(v));
  assert.equal(wl.queuesBanner(q("S1", 5)), false);
  assert.equal(wl.queuesBanner(q("S0", 1)), true);
  const src = read(W, ["queues-screen.jsx"]);
  assert.match(src, /queuesBanner\(q\.data\?\.queues\)/);
});

test("legal case: only the instructed action, while received; the view uses the server's IST strings", () => {
  const vocab = { actions: ["dismiss", "hide_profile", "remove_avatar", "escalate"], reason_codes: ["legal_order"], clearable_fields: ["bio"], escalate_lanes: ["L"] };
  for (const legal of [null, { instruction: "restrict", state: "received" }, { instruction: "restrict", state: "applied" }, { instruction: "remove_avatar", state: "received" }, { instruction: "other", state: "received" }]) {
    const c = { vocab, legal };
    assert.deepEqual(wl.legalVocab(c), ml.legalVocab(c));
  }
  assert.deepEqual(wl.legalVocab({ vocab, legal: { instruction: "restrict", state: "received" } }).actions, ["hide_profile"]);
  const l = { authority: "court", instruction: "restrict", verification: "court_portal", state: "received", received_at: "x", received_at_ist: "5 Dec 2026, 3:30 pm IST" };
  assert.deepEqual(wl.legalView(l, "6 Dec 2026, 3:30 pm IST"), ml.legalView(l, "6 Dec 2026, 3:30 pm IST"));
  assert.deepEqual(wl.LEGAL_ACTION, ml.LEGAL_ACTION);
});

test("note count, appeal mapping, kept choice, body and the lane A route equal mobile", () => {
  for (const c of [{ notes: [1, 2] }, { note_count: 3, notes: [] }, { note_count: 0, notes: [1] }]) assert.equal(wc.noteCount(c), mc.noteCount(c));
  for (const [s, code] of [[404], [404, "x"], [409, "case_changed"], [409, "restricted_by_policy"], [409, "subject_changed"], [422], [500], [0]]) {
    assert.deepEqual(wa.appealDecisionOutcome(s, code), ma.appealDecisionOutcome(s, code), `${s} ${code}`);
  }
  assert.deepEqual(wa.appealDecisionOutcome(409, "restricted_by_policy"), { kind: "conflict", key: "safety.appeal.err.restricted" });
  assert.equal(wa.appealDecisionOutcome(404).kind, "lost");
  const v = { decisions: ["uphold", "reverse"], reason_codes: ["no_violation", "harassment"] };
  const prev = { decision: "reverse", reason: "no_violation", note: "kept" };
  for (const [p, vv] of [[prev, v], [prev, { ...v, reason_codes: ["harassment"] }], [prev, { ...v, decisions: ["uphold"] }], [null, v], [prev, undefined]]) {
    assert.deepEqual(wa.keepAppealChoice(p, vv), ma.keepAppealChoice(p, vv));
  }
  assert.deepEqual(wa.keepAppealChoice(prev, v), prev);
  for (const ch of [prev, { ...prev, note: "  " }]) assert.deepEqual(wa.appealBody({ case_id: "c", rev: 2 }, ch), ma.appealBody({ case_id: "c", rev: 2 }, ch));
  for (const s of ["A", "S0", "L"]) assert.equal(wa.caseRoute(s), ma.caseRoute(s));
  assert.match(read(W, ["queues-screen.jsx"]), /navigate\(`\$\{caseRoute\(r\.data\.claim\.severity\)\}\?case_id=/);
});

test("reporter notes and the legal reference: read only on a tap, kept in component state only", () => {
  const notes = read(W, ["reporter-notes.jsx"]);
  assert.match(notes, /const \[notes, setNotes\] = useState\(null\)/);
  assert.match(notes, /async function show\(\) \{[\s\S]*readEvidence\(caseId, "review"\)[\s\S]*setNotes\(r\.data\.notes\)/);
  assert.match(notes, /onClick=\{show\}/);
  assert.equal((notes.match(/readEvidence\(/g) ?? []).length, 1, "one read, in the tap handler");
  const legal = read(W, ["legal-panel.jsx"]);
  assert.match(legal, /async function showReference\(\) \{[\s\S]*readEvidence\(data\.case_id, "legal"\)/);
  assert.match(legal, /onClick=\{showReference\}/);
  const all = read(W, ["reporter-notes.jsx", "legal-panel.jsx", "console-api.js", "case-parts.jsx", "case-screen.jsx", "appeal-case-screen.jsx", "appeal-parts.jsx"]);
  assert.doesNotMatch(all, /localStorage|sessionStorage|indexedDB|caches\.|\bfetch\(/);
  assert.doesNotMatch(read(W, ["case-parts.jsx"]), /data\.notes\.map/); // the case read's notes are no longer shown
  assert.ok(read(W, ["console-api.js"]).includes('authed(`/api/v1/safety/cases/${enc(case_id)}/evidence`, { method: "POST", body: { purpose } })'));
});

test("pages: the Expo keys and test IDs; strings in en and hi with no final punctuation", () => {
  const pairs = [[["appeal-case-screen.jsx", "appeal-parts.jsx"], ["appeal-case-screen.tsx"]], [["reporter-notes.jsx"], ["reporter-notes.tsx"]], [["legal-panel.jsx"], ["legal-panel.tsx"]]];
  for (const [wf, mf] of pairs) {
    const ws = read(W, wf);
    const ms = read(M, mf);
    for (const id of ids(ms)) assert.ok(ids(ws).has(id), `${mf}: test ID ${id}`);
    for (const k of keys(ms)) assert.ok(ws.includes(`"${k}"`) || ws.includes(`\`${k}`), `${mf}: key ${k}`);
  }
  const ks = Object.keys(strings).filter((k) => /^safety\.(appeal|legal)\./.test(k) || ["safety.console.showNotes", "safety.console.hideNotes", "safety.console.noteCount", "safety.console.notesFailed"].includes(k));
  assert.ok(ks.length >= 25, String(ks.length));
  for (const k of ks) for (const l of ["en", "hi"]) {
    assert.ok(strings[k][l], `${k} ${l}`);
    assert.doesNotMatch(strings[k][l], /[.।]$/, `${k} ${l}`);
  }
});
