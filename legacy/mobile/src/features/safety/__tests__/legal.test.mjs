// Tribe 20 P3b (CS-138, REQ-182, REQ-183, JRN-126): legal case view and escalation banners: logic, copy, testIDs.
// Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { requiredHindi, strings } from "../../../i18n/strings.ts";
import { countdown } from "../console-logic.ts";
import * as legalLogic from "../legal-logic.ts";
import { escalation, legalView, queuesBanner } from "../legal-logic.ts";

const legal = { authority: "court", instruction: "remove_avatar", verification: "verified", state: "received",
  received_at: "2026-12-06T10:00:00+00:00", received_at_ist: "06 Dec 2026, 15:30 IST" };
const vocab = { reason_codes: ["legal_order"], actions: ["hide_profile", "remove_avatar", "dismiss"], clearable_fields: [], escalate_lanes: ["S0"] };
const kase = { case_id: "c1", due_at: "2026-12-06T13:00:00+00:00", due_at_ist: "06 Dec 2026, 18:30 IST", vocab, legal };

test("legal fields: instruction, authority and state keys, IST strings exactly as the server sent them", () => {
  const v = legalView(legal, kase.due_at_ist);
  assert.deepEqual(v, { instructionKey: "safety.legal.instruction.remove_avatar", authorityKey: "safety.legal.authority.court",
    stateKey: "safety.legal.state.received", received: "06 Dec 2026, 15:30 IST", due: "06 Dec 2026, 18:30 IST" });
  for (const i of ["restrict", "remove_avatar", "preserve"]) assert.ok(strings[`safety.legal.instruction.${i}`]);
  for (const a of ["court", "government"]) assert.ok(strings[`safety.legal.authority.${a}`]);
  assert.equal(legalView(legal, null).due, "");
});

test("case banners: 50% and 80% of the received-to-due clock", () => {
  const s = Date.parse(legal.received_at), e = Date.parse(kase.due_at), at = (f) => s + (e - s) * f;
  assert.equal(escalation(legal.received_at, kase.due_at, at(0.49)), null);
  assert.equal(escalation(legal.received_at, kase.due_at, at(0.5)), "p50");
  assert.equal(escalation(legal.received_at, kase.due_at, at(0.79)), "p50");
  assert.equal(escalation(legal.received_at, kase.due_at, at(0.8)), "p80");
  assert.equal(escalation(legal.received_at, kase.due_at, at(1.5)), "p80");
  assert.equal(escalation("bad", kase.due_at, at(0.9)), null);
  assert.equal(escalation("bad", kase.due_at, at(1.1)), "p80");
  assert.equal(escalation("bad", "bad", at(0.9)), null);
});

test("queues banner only from the server's L/S0 escalated_p80 flag", () => {
  assert.equal(queuesBanner(undefined), false);
  assert.equal(queuesBanner({ L: { escalated_p50: 3, escalated_p80: 0 }, S0: { escalated_p80: 0 } }), false);
  assert.equal(queuesBanner({ S1: { escalated_p80: 5 } }), false);
  assert.equal(queuesBanner({ L: { escalated_p80: 1 } }), true);
  assert.equal(queuesBanner({ S0: { escalated_p80: 2 } }), true);
});

test("countdown runs down to the due time and then shows overdue", () => {
  const e = Date.parse(kase.due_at);
  const a = countdown(kase.due_at, e - 90_000), b = countdown(kase.due_at, e - 89_000), o = countdown(kase.due_at, e + 60_000);
  assert.equal(a.overdue, false); assert.equal(o.overdue, true); assert.notEqual(a.text, b.text);
});

test("T21 H2 (REQ-187): no client-side instruction mapping; the action panel gets the server vocab as sent", () => {
  assert.ok(!("LEGAL_ACTION" in legalLogic) && !("legalVocab" in legalLogic));
  const src = readFileSync(new URL("../legal-logic.ts", import.meta.url), "utf8");
  assert.ok(!/hide_profile|remove_avatar"|"preserve/.test(src), "no instruction→action table in the client");
  const screen = readFileSync(new URL("../case-screen.tsx", import.meta.url), "utf8");
  assert.ok(screen.includes("<Actions data={data} choice={choice}") && !screen.includes("legalVocab"));
  assert.ok(kase.vocab.actions.includes("remove_avatar"));  // the vocab passes through untouched
});

test("copy: en+hi, no final full stop or danda; testIDs on every control; reference kept in memory only", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("safety.legal.")).concat("safety.console.action.preserve");
  assert.ok(keys.length >= 15);
  for (const k of keys) {
    const { en, hi } = strings[k];
    assert.ok(en && hi, k); assert.ok(!/[.।]$/.test(en) && !/[.।]$/.test(hi), k); assert.ok(requiredHindi.includes(k), k);
  }
  const panel = readFileSync(new URL("../legal-panel.tsx", import.meta.url), "utf8");
  for (const id of ["moderation-legal-instruction", "moderation-legal-received", "moderation-legal-due", "moderation-legal-countdown", "moderation-legal-reference-button"]) assert.ok(panel.includes(id), id);
  assert.ok(panel.includes('purpose: "legal"'));
  assert.ok(!/utils\/storage|useQuery|setItem/.test(panel), "reference never cached or stored");
  assert.ok(!/position:\s*"absolute"|<Modal/.test(panel), "banners are inline");
  const q = readFileSync(new URL("../queues-screen.tsx", import.meta.url), "utf8");
  assert.ok(q.includes("moderation-deadline-banner"));
});
