// Tribe 20 P2b (CS-137, REQ-173-REQ-175, JRN-122): notices, appeals and the appeal case: logic, copy and testIDs.
// Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { requiredHindi, strings } from "../../../i18n/strings.ts";
import {
  appealBody, appealBy, appealDecisionOutcome, appealReady, appealResult, caseRoute, hasActiveNotice, istDate,
  keepAppealChoice, mergeNotices, nextKey, noticeView, snapshotFields, STATEMENT_MAX, statementLength, windowLeft,
} from "../appeal-logic.ts";

const src = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-06T10:00:00Z");
const notice = (over = {}) => ({
  decision_id: "dec_1", action: "hide_profile", reason_code: "harassment", decided_at: "2026-12-01T20:00:00Z",
  appeal_window_ends_at: "2026-12-15T20:00:00Z", appeal: null, ...over,
});

test("IST dates: the decision date and the appeal-by moment are in Asia/Kolkata, whatever the device zone", () => {
  assert.equal(istDate("2026-12-01T20:00:00Z", "en-IN"), "2 Dec 2026"); // 01:30 IST the next day
  assert.equal(istDate("2026-12-01T18:29:00Z", "en-IN"), "1 Dec 2026"); // 23:59 IST the same day
  assert.match(appealBy("2026-12-15T20:00:00Z", "en-IN"), /^16 Dec 2026, 1:29\s?am$/i); // the last minute of a half-open window
  assert.equal(istDate(null, "en-IN"), "");
  assert.equal(istDate("nope", "en-IN"), "");
});

test("the countdown to the window end, and closed once it passes", () => {
  assert.deepEqual(windowLeft("2026-12-15T20:00:00Z", NOW), { days: 9, hours: 10 });
  assert.deepEqual(windowLeft("2026-12-06T10:59:59Z", NOW), { days: 0, hours: 0 });
  assert.equal(windowLeft("2026-12-06T10:00:00Z", NOW), null);
  assert.equal(windowLeft("2026-12-01T10:00:00Z", NOW), null);
});

test("notice formatting: action and reason keys, appeal form only while open and unappealed, status with its date", () => {
  const v = noticeView(notice(), NOW);
  assert.equal(v.actionKey, "safety.notices.action.hide_profile");
  assert.equal(v.reasonKey, "safety.console.reasonCode.harassment");
  assert.equal(v.canAppeal, true);
  assert.equal(v.statusKey, null);
  assert.equal(noticeView(notice({ appeal_window_ends_at: "2026-12-05T00:00:00Z" }), NOW).canAppeal, false);
  const ap = { appeal_id: "apl_1", status: "in_review", submitted_at: "2026-12-02T00:00:00Z", in_review_at: "2026-12-03T00:00:00Z", decided_at: null };
  const r = noticeView(notice({ appeal: ap }), NOW);
  assert.equal(r.canAppeal, false);
  assert.equal(r.statusKey, "safety.notices.status.in_review");
  assert.equal(r.statusAt, "2026-12-03T00:00:00Z");
  const done = noticeView(notice({ appeal: { ...ap, status: "reversed", decided_at: "2026-12-04T00:00:00Z" } }), NOW);
  assert.equal(done.statusKey, "safety.notices.status.reversed");
  assert.equal(done.statusAt, "2026-12-04T00:00:00Z");
  for (const s of ["submitted", "in_review", "upheld", "reversed"]) assert.ok(strings[`safety.notices.status.${s}`]);
  assert.equal(mergeNotices([[notice()], [notice(), notice({ decision_id: "dec_2" })]]).length, 2);
});

test("the inline Profile notice: open to appeal, or under appeal; not once decided or closed", () => {
  assert.equal(hasActiveNotice([notice()], NOW), true);
  assert.equal(hasActiveNotice([notice({ appeal_window_ends_at: "2026-12-05T00:00:00Z" })], NOW), false);
  const ap = (status) => ({ appeal_id: "a", status, submitted_at: "x", in_review_at: null, decided_at: null });
  assert.equal(hasActiveNotice([notice({ appeal: ap("submitted"), appeal_window_ends_at: "2026-12-05T00:00:00Z" })], NOW), true);
  assert.equal(hasActiveNotice([notice({ appeal: ap("upheld") })], NOW), false);
  assert.equal(hasActiveNotice([], NOW), false);
});

test("appeal answers: the window-closed 409 has its own message, a timeout is retryable, the rest map", () => {
  assert.deepEqual(appealResult(true, 201), { kind: "done" });
  assert.deepEqual(appealResult(false, 409, "appeal_window_closed"), { kind: "closed", key: "safety.notices.err.closed" });
  for (const [s, c] of [[0], [408], [500], [503], [409, "idempotency_in_progress"]]) assert.equal(appealResult(false, s, c).kind, "retry");
  assert.equal(appealResult(false, 404).key, "safety.notices.err.gone");
  assert.equal(appealResult(false, 422, "statement_invalid").key, "safety.notices.err.invalid");
  assert.equal(appealResult(false, 409, "idempotency_conflict").key, "safety.notices.err.failed");
});

test("a retry after a timeout reuses its Idempotency-Key; any other answer gets a fresh one", () => {
  let n = 0;
  const fresh = () => `k${++n}`;
  const k1 = nextKey(null, null, fresh);
  assert.equal(k1, "k1");
  assert.equal(nextKey(k1, appealResult(false, 0), fresh), "k1"); // the timeout: same request again
  assert.equal(nextKey(k1, appealResult(false, 503), fresh), "k1");
  assert.equal(nextKey(k1, appealResult(false, 422, "statement_too_long"), fresh), "k2"); // a changed statement is new
  assert.equal(nextKey("k2", appealResult(true, 201), fresh), "k3");
});

test("the statement counter counts NFC code points, trimmed, against 1,000", () => {
  assert.equal(STATEMENT_MAX, 1000);
  assert.equal(statementLength("  Cafe\u0301  "), 4);
  assert.equal(statementLength("नमस्ते"), [..."नमस्ते".normalize("NFC")].length);
});

test("console: lane A opens the appeal screen; 409s have their own messages; a 404 is lost; the choice is kept", () => {
  assert.equal(caseRoute("A"), "/moderation-appeal");
  assert.equal(caseRoute("S2"), "/moderation-case");
  assert.deepEqual(appealDecisionOutcome(409, "restricted_by_policy"), { kind: "conflict", key: "safety.appeal.err.restricted" });
  assert.deepEqual(appealDecisionOutcome(409, "case_changed"), { kind: "conflict", key: "safety.console.err.case_changed" });
  assert.deepEqual(appealDecisionOutcome(409, "subject_changed"), { kind: "conflict", key: "safety.console.err.subject_changed" });
  assert.deepEqual(appealDecisionOutcome(404), { kind: "lost" });
  assert.equal(strings["safety.console.lost"].en, "This case is no longer yours");
  const vocab = { decisions: ["uphold", "reverse"], reason_codes: ["no_violation", "harassment"] };
  const ch = { decision: "reverse", reason: "no_violation", note: "n" };
  assert.deepEqual(keepAppealChoice(ch, vocab), ch);
  assert.deepEqual(keepAppealChoice({ ...ch, reason: "gone" }, vocab), { ...ch, reason: null });
  assert.equal(keepAppealChoice({ ...ch, decision: "overturn" }, vocab), null);
  assert.equal(appealReady(ch, 1, 500), true);
  assert.equal(appealReady({ ...ch, reason: null }, 1, 500), false);
  const c = { case_id: "apl_1", rev: 3 };
  assert.deepEqual(appealBody(c, ch), { decision: "reverse", reason_code: "no_violation", expected_rev: 3, note: "n" });
  assert.deepEqual(appealBody(c, { ...ch, note: " " }), { decision: "reverse", reason_code: "no_violation", expected_rev: 3 });
  assert.deepEqual(snapshotFields({ headline: "Hi", avatar: { asset_id: "a" }, pronouns: "" }), [{ field: "headline", value: "Hi" }]);
});

test("copy: English and Hindi for every new key, no final full stop or danda", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("safety.notices.") || k.startsWith("safety.appeal.") || k === "safety.console.lane.A");
  assert.ok(keys.length >= 40);
  for (const k of keys) {
    const e = strings[k];
    assert.ok(e.en && e.hi, k);
    assert.ok(!/[.।]$/.test(e.en) && !/[.।]$/.test(e.hi), k);
    assert.ok(requiredHindi.includes(k), k);
  }
});

test("testIDs on every control, and the T20 routes are in mobile uses (T21 H1, after T20-C1)", () => {
  const n = src("../notices-screen.tsx");
  for (const id of ["account-notices", "account-notices-loading", "account-notices-error", "account-notices-retry-button", "account-notices-empty",
    "account-notices-more-button", "notice-appeal-open-", "notice-appeal-input-", "notice-appeal-counter-", "notice-appeal-submit-",
    "notice-appeal-error-", "notice-status-", "notice-appeal-by-"]) assert.ok(n.includes(id), id);
  const a = src("../appeal-case-screen.tsx");
  for (const id of ["moderation-appeal-original", "moderation-appeal-snapshot", "moderation-appeal-statement", "moderation-appeal-decision-",
    "moderation-appeal-reason-", "moderation-appeal-note-input", "moderation-appeal-next-button", "moderation-appeal-confirm-button",
    "moderation-appeal-confirm-back-button", "moderation-appeal-conflict", "moderation-appeal-release-button"]) assert.ok(a.includes(id), id);
  assert.ok(src("../notice-inline.tsx").includes("profile-notice-inline-open-button"));
  assert.ok(src("../../relationships/blocked-row.tsx").includes("profile-account-notices-row"));
  const use = JSON.parse(src("../../../contract/api-use.json"));
  for (const [m, p] of [["GET", "/api/v1/safety/notices/mine"], ["POST", "/api/v1/safety/appeals"], ["GET", "/api/v1/safety/appeals/{case_id}"],
    ["POST", "/api/v1/safety/appeals/{case_id}/decisions"]]) assert.ok(use.uses.some((u) => u.method === m && u.path === p) && !use.unchecked.some((u) => u.path === p), p);
  assert.ok(src("../appeal-api.ts").includes("idempotencyKey: key"));
});
