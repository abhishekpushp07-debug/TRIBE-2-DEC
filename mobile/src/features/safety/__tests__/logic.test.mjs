// Tribe 19 P1b (CS-133, JRN-97): report sheet and My reports logic, copy and testIDs.
// Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { requiredHindi, strings } from "../../../i18n/strings.ts";
import { CATEGORIES, mergeReports, NOTE_MAX, noteLength, receiptRef, reportMessageKey, STATE_KEY } from "../logic.ts";

const src = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

test("the sheet offers the nine member categories, never legal_order", () => {
  assert.deepEqual([...CATEGORIES], ["child_safety", "intimate_imagery", "self_harm", "violence_threat", "harassment",
    "hate", "impersonation", "spam", "other"]);
  for (const k of CATEGORIES) assert.ok(strings[`safety.category.${k}`], k);
  assert.ok(!CATEGORIES.includes("legal_order"));
});

test("the counter counts like the server: NFC, trimmed, code points; 500 is the limit", () => {
  assert.equal(NOTE_MAX, 500);
  assert.equal(noteLength("  hi  "), 2);
  assert.equal(noteLength("e\u0301"), 1); // NFC composes é
  assert.equal(noteLength("😀"), 1);
  assert.equal(noteLength("x".repeat(501)), 501);
});

test("refusals map to neutral copy; the receipt reference is the receipt's tail", () => {
  assert.equal(reportMessageKey(422, "report_self"), "safety.report.self");
  assert.equal(reportMessageKey(429, "report_limit"), "safety.report.limit");
  assert.equal(reportMessageKey(422, "report_note_invalid"), "safety.report.noteInvalid");
  assert.equal(reportMessageKey(422, "report_note_too_long"), "safety.report.noteInvalid");
  assert.equal(reportMessageKey(0), "safety.report.failed");
  assert.equal(reportMessageKey(503, "overloaded"), "safety.report.failed");
  assert.equal(receiptRef("rpt_01JABCDEFGHJKMNPQRSTVWXYZ"), "RSTVWXYZ");
});

test("my reports: pages merge in order without duplicates; three states", () => {
  const r = (id) => ({ receipt_id: id, kind: "profile", category: "spam", state: "received", received_at: "2026-12-01T00:00:00Z", reviewed_at: null });
  assert.deepEqual(mergeReports([[r("a"), r("b")], [r("b"), r("c")]]).map((x) => x.receipt_id), ["a", "b", "c"]);
  assert.deepEqual(Object.keys(STATE_KEY), ["received", "in_review", "reviewed"]);
  assert.equal(strings["safety.state.received"].en, "Received");
  assert.equal(strings["safety.state.in_review"].en, "In review");
  assert.equal(strings["safety.state.reviewed"].en, "Reviewed");
});

test("report copy: English and Hindi for every key, no final punctuation; the thanks is exact", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("safety."));
  assert.ok(keys.length >= 29);
  for (const k of keys) {
    assert.ok(requiredHindi.includes(k), `${k}: Hindi required`);
    for (const s of [strings[k].en, strings[k].hi]) {
      assert.ok(s && s.trim() === s, `${k}: empty or padded`);
      assert.ok(!/[.।!?]$/.test(s), `${k}: final punctuation`);
    }
  }
  assert.equal(strings["safety.report.thanks"].en, "Thanks. We got your report");
  assert.ok(strings["safety.report.reference"].hi.includes("{ref}"));
});

test("entry points: More → Report on the card, Report per blocked row, My reports on Profile", () => {
  assert.match(src("../../relationships/card-screen.tsx"), /testID="member-card-report-button"/);
  assert.match(src("../../relationships/card-screen.tsx"), /<ReportSheet testID="member-card-report-sheet"/);
  assert.match(src("../../relationships/blocked-screen.tsx"), /testID=\{`blocked-report-\$\{b\.handle\}`\}/);
  assert.match(src("../../relationships/blocked-row.tsx"), /href: "\/my-reports", testID: "profile-my-reports-row"/);
});

test("every report control has a testID, and the T19 routes are in uses since T19-C1 (T20 H1)", () => {
  for (const f of ["../report-sheet.tsx", "../my-reports-screen.tsx"]) {
    for (const b of src(f).match(/<(Button|TribePressable|TextInput)\b[^>]*>/g) ?? []) assert.ok(/testID=/.test(b), `${f}: ${b.slice(0, 60)}`);
  }
  const use = JSON.parse(src("../../../contract/api-use.json"));
  const used = use.uses.map((u) => `${u.method} ${u.path}`);
  for (const r of ["POST /api/v1/reports", "GET /api/v1/reports/mine", "GET /api/v1/safety/staff/me", "GET /api/v1/safety/queues",
    "POST /api/v1/safety/claims", "POST /api/v1/safety/claims/{case_id}/renew", "DELETE /api/v1/safety/claims/{case_id}",
    "GET /api/v1/safety/cases/{case_id}", "POST /api/v1/safety/cases/{case_id}/actions"]) assert.ok(used.includes(r), r);
  assert.ok(!use.unchecked.some((u) => used.includes(`${u.method} ${u.path}`)));
});
