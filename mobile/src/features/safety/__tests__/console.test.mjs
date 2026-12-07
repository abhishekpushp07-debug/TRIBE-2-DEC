// Tribe 19 P3b (CS-136, REQ-149-REQ-152, JRN-109, JRN-110): moderator console logic, copy and testIDs.
// Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { requiredHindi, strings } from "../../../i18n/strings.ts";
import { actionBody, actionOutcome, age, countdown, keepChoice, queueRows, ready, renewDelay, subjectView } from "../console-logic.ts";

const src = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const vocab = { reason_codes: ["no_violation", "harassment"], actions: ["dismiss", "hide_profile", "escalate", "clear_fields"],
  clearable_fields: ["headline", "pronouns"], escalate_lanes: ["L", "S0"] };

test("queue rows keep the server's lane order and format every number (Q-11: open count and oldest age)", () => {
  const q = { queues: { L: { open: 0, oldest_age_s: null, due_within_1h: 0, past_due: 0 },
    S0: { open: 3, oldest_age_s: 59, due_within_1h: 1, past_due: 2 }, S1: { open: 1, oldest_age_s: 60, due_within_1h: 0, past_due: 0 },
    S2: { open: 5, oldest_age_s: 7200, due_within_1h: 0, past_due: 0 }, S3: { open: 9, oldest_age_s: 3 * 86400 + 5, due_within_1h: 0, past_due: 0 } } };
  const rows = queueRows(q);
  assert.deepEqual(rows.map((r) => r.lane), ["L", "S0", "S1", "S2", "S3"]);
  assert.deepEqual(rows[1], { lane: "S0", open: 3, dueSoon: 1, pastDue: 2, age: { n: 59, unit: "s" } });
  assert.equal(rows[0].age, null);
  assert.deepEqual(rows.slice(2).map((r) => r.age), [{ n: 1, unit: "m" }, { n: 2, unit: "h" }, { n: 3, unit: "d" }]);
  assert.deepEqual(queueRows(undefined), []);
  assert.equal(age(-1), null);
});

test("the countdown ticks to due_at and turns overdue after it", () => {
  const due = "2026-12-05T12:00:00.000Z";
  const at = (iso) => countdown(due, Date.parse(iso));
  assert.deepEqual(at("2026-12-05T10:58:57Z"), { overdue: false, text: "01:01:03" });
  assert.deepEqual(at("2026-12-03T11:00:00Z"), { overdue: false, text: "2d 01:00:00" });
  assert.deepEqual(at("2026-12-05T12:00:00Z"), { overdue: true, text: "00:00:00" });
  assert.deepEqual(at("2026-12-05T12:05:09Z"), { overdue: true, text: "00:05:09" });
});

test("REQ-151: each 409 has its own message, any 404 means the case is no longer yours", () => {
  assert.deepEqual(actionOutcome(409, "case_changed"), { kind: "conflict", key: "safety.console.err.case_changed" });
  assert.deepEqual(actionOutcome(409, "subject_changed"), { kind: "conflict", key: "safety.console.err.subject_changed" });
  assert.deepEqual(actionOutcome(409, "restricted_by_policy"), { kind: "conflict", key: "safety.console.err.restricted" });
  assert.deepEqual(actionOutcome(404, "not_found"), { kind: "lost" });
  assert.deepEqual(actionOutcome(404), { kind: "lost" });
  assert.equal(actionOutcome(422, "reason_unknown").kind, "failed");
  assert.equal(actionOutcome(500).kind, "failed");
  assert.equal(actionOutcome(409, "something_else").kind, "failed");
});

test("REQ-151: the reload keeps the chosen action and reason while the server still offers them", () => {
  const ch = { action: "escalate", reason: "harassment", lane: "S0", fields: [], note: "x" };
  assert.deepEqual(keepChoice(ch, vocab), ch);
  assert.equal(keepChoice(ch, { ...vocab, reason_codes: ["no_violation"] }).reason, null);
  assert.equal(keepChoice(ch, { ...vocab, actions: ["dismiss"] }), null);
  assert.deepEqual(keepChoice({ ...ch, action: "clear_fields", lane: null, fields: ["headline", "gone"] }, vocab).fields, ["headline"]);
  assert.equal(keepChoice(null, vocab), null);
});

test("an action is ready only with a reason, a lane for escalate, fields for clear, and a note in bounds", () => {
  const base = { action: "dismiss", reason: null, lane: null, fields: [], note: "" };
  assert.equal(ready(base, 0, 500), false);
  assert.equal(ready({ ...base, reason: "no_violation" }, 0, 500), true);
  assert.equal(ready({ ...base, reason: "no_violation" }, 501, 500), false);
  assert.equal(ready({ ...base, action: "escalate", reason: "legal" }, 0, 500), false);
  assert.equal(ready({ ...base, action: "escalate", reason: "legal", lane: "L" }, 0, 500), true);
  assert.equal(ready({ ...base, action: "clear_fields", reason: "spam" }, 0, 500), false);
});

test("the action body sends back the case rev and the subject profile_rev the case read gave (D-79)", () => {
  const c = { case_id: "case_1", rev: 7, subject: { fields: {}, profile_rev: 12 } };
  assert.deepEqual(actionBody(c, { action: "hide_profile", reason: "harassment", lane: null, fields: [], note: " " }),
    { action: "hide_profile", reason_code: "harassment", expected_rev: 7, expected_profile_rev: 12 });
  assert.deepEqual(actionBody(c, { action: "escalate", reason: "legal", lane: "L", fields: [], note: "why" }),
    { action: "escalate", reason_code: "legal", expected_rev: 7, expected_profile_rev: 12, note: "why", lane: "L" });
});

test("the subject view shows text fields and the avatar only with its staff read grant; renew halfway", () => {
  const v = subjectView({ display_name: "Sam", headline: "", pronouns: "they", avatar: { asset_id: "ast_1", read_grant: "g" } });
  assert.deepEqual(v.text.map((f) => f.field), ["display_name", "pronouns"]);
  assert.deepEqual(v.avatar, { assetId: "ast_1", grant: "g" });
  assert.equal(subjectView({ avatar: { asset_id: "ast_1" } }).avatar, null);
  assert.equal(renewDelay(new Date(60 * 60_000).toISOString(), 0), 30 * 60_000);
  assert.equal(renewDelay(new Date(1000).toISOString(), 0), 10_000);
});

test("no mirrored policy: the app never lists reason codes, actions, lanes or clearable fields itself", () => {
  const logic = src("../console-logic.ts") + src("../case-screen.tsx") + src("../queues-screen.tsx");
  for (const code of ["needs_senior_review", "sexual_content", "\"no_violation\"", "\"unhide_profile\"", "[\"L\", \"S0\"]"]) {
    assert.ok(!logic.includes(code), code);
  }
  assert.ok(src("../case-screen.tsx").includes("reasonsFor(v, choice.action).map") && src("../case-screen.tsx").includes("v.actions.map")) // T21 P4c (D-109): the per-action reasons, from the server;
});

test("copy: English and Hindi for every console key, no final full stop or danda, all required in Hindi", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("safety.console."));
  assert.ok(keys.length >= 60);
  for (const k of keys) {
    const e = strings[k];
    assert.ok(e.en && e.hi, k);
    assert.ok(!/[.।]$/.test(e.en) && !/[.।]$/.test(e.hi), k);
    assert.ok(requiredHindi.includes(k), k);
  }
  assert.equal(strings["safety.console.nothing"].en, "Nothing waiting in your queues");
  assert.equal(strings["safety.console.lost"].en, "This case is no longer yours");
});

test("testIDs on every control, and the Moderation row hides on a 404 without any error UI", () => {
  const caseSrc = src("../case-screen.tsx");
  for (const id of ["moderation-case-countdown", "moderation-case-severity", "moderation-reason-picker", "moderation-note-input",
    "moderation-note-counter", "moderation-next-button", "moderation-confirm-button", "moderation-confirm-back-button",
    "moderation-case-release-button", "moderation-case-conflict", "moderation-case-subject", "moderation-case-retry-button"]) {
    assert.ok(caseSrc.includes(id), id);
  }
  const q = src("../queues-screen.tsx");
  for (const id of ["moderation-claim-button", "moderation-notice", "moderation-queue-${r.lane}-open", "moderation-queue-${r.lane}-oldest",
    "moderation-queue-${r.lane}-due", "moderation-retry-button", "moderation-loading"]) assert.ok(q.includes(id), id);
  const row = src("../moderation-row.tsx");
  assert.ok(row.includes("r.ok ? r.data : null") && row.includes("if (!me.data) return null") && !row.includes("ErrorText"));
  assert.ok(src("../console-api.ts").includes("x-read-grant") && caseSrc.includes('cachePolicy="none"'));
});

test("leaving a case without acting releases the claim; a lost case keeps its message even when the grant is gone", () => {
  const caseSrc = src("../case-screen.tsx");
  assert.ok(/useEffect\(\(\) => \(\) => \{[^\n]*\n\s*if \(!settled\.current && id\) release\(id\)/.test(caseSrc) && caseSrc.includes("}, [id]);"));
  for (const mark of ["settled.current = true;\n      await qc.invalidateQueries", "settled.current = true;\n    await release(id)"]) {
    assert.ok(caseSrc.includes(mark), mark);
  }
  assert.ok(caseSrc.includes("{data || q.isError ? ("), "release also in the error state");
  assert.ok(src("../queues-screen.tsx").includes("if (!params.lost) router.back();"));
});


test("T20 P1: reporter notes come only from the purpose-coded evidence read, held in component memory", async () => {
  const { noteCount } = await import("../console-logic.ts");
  assert.equal(noteCount({ notes: [], note_count: 3 }), 3);
  assert.equal(noteCount({ notes: [{}, {}] }), 2); // a T19 (N-1) server
  const api = src("../console-api.ts");
  assert.ok(api.includes("`${S}/cases/${id}/evidence`, { method: \"POST\", body: { purpose: \"review\" } }"));
  const rn = src("../reporter-notes.tsx");
  assert.ok(!/useQuery|setQueryData|storage/.test(rn), "notes never in the query cache or on disk");
  for (const id of ["moderation-reporter-notes", "moderation-note-count", "moderation-show-notes-button", "moderation-notes-error",
    "moderation-hide-notes-button"]) assert.ok(rn.includes(`testID="${id}"`), id);
  assert.ok(!src("../case-screen.tsx").includes("data.notes.map"), "the case screen no longer renders notes from the case read");
  for (const k of ["safety.console.noteCount", "safety.console.showNotes", "safety.console.hideNotes", "safety.console.notesFailed"]) {
    assert.ok(requiredHindi.includes(k) && strings[k].hi && !/[.।]$/.test(strings[k].en) && !/[.।]$/.test(strings[k].hi), k);
  }
  const use = JSON.parse(src("../../../contract/api-use.json"));
  assert.ok(use.uses.some((u) => u.method === "POST" && u.path === "/api/v1/safety/cases/{case_id}/evidence")); // T21 H1: moved from unchecked after T20-C1
});
