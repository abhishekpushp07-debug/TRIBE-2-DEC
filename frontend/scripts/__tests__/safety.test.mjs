// Tribe 19w-a: web features/safety/logic.js equals mobile logic.ts (the error mapping, the note counter, the receipt
// reference, the merge); every report string exists in en and hi with no final "." or "।"; each web screen has the
// Expo screen's keys and test IDs; the client sends the same routes and body. A refusal keeps the form as typed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

const W = join(FRONTEND, "src/features/safety");
const M = join(MOBILE, "src/features/safety");
const w = await import(pathToFileURL(join(W, "logic.js")).href);
const m = await import(pathToFileURL(join(M, "logic.ts")).href);
const read = (dir, files) => files.map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const ids = (s) => new Set([...s.matchAll(/(?:testID|testId|data-testid)=(?:"([^"]+)"|\{`([^`]+)`\})/g)].map((x) => (x[1] ?? x[2]).replace(/\$\{[^}]+\}/g, "${}")));
const keys = (s) => new Set([...s.matchAll(/["`]((?:safety|action|relationships|profile)\.[\w.]+?)["`]/g)].map((x) => x[1]));

test("error mapping equals mobile, and the Expo copy for each refusal", () => {
  const cases = [[422, "report_self"], [429, "report_limit"], [422, "report_limit"], [422, "report_note_invalid"], [422, "report_note_too_long"],
    [422, "report_kind_unavailable"], [429, undefined], [0, undefined], [500, undefined], [422, "validation_error"]];
  for (const [s, c] of cases) assert.equal(w.reportMessageKey(s, c), m.reportMessageKey(s, c), `${s} ${c}`);
  assert.equal(w.reportMessageKey(422, "report_self"), "safety.report.self");
  assert.equal(w.reportMessageKey(429, "report_limit"), "safety.report.limit");
  assert.equal(w.reportMessageKey(422, "report_note_too_long"), "safety.report.noteInvalid");
  assert.equal(w.reportMessageKey(422, "report_kind_unavailable"), "safety.report.failed");
});

test("counter: NFC, trimmed, code points, as the server counts; equals mobile", () => {
  const cases = ["", "   ", "abc", "  abc  ", "e\u0301", "é", "😀😀", "नमस्ते", "a".repeat(500), "a".repeat(501), ` ${"😀".repeat(500)} `];
  for (const v of cases) assert.equal(w.noteLength(v), m.noteLength(v), JSON.stringify(v.slice(0, 12)));
  assert.equal(w.noteLength("e\u0301"), 1);
  assert.equal(w.noteLength("😀😀"), 2);
  assert.equal(w.noteLength(` ${"😀".repeat(500)} `), 500);
  assert.equal(w.NOTE_MAX, m.NOTE_MAX);
  assert.ok(w.noteLength("a".repeat(501)) > w.NOTE_MAX); // Submit is disabled and the counter turns danger
});

test("receipt, states, categories and merge equal mobile", () => {
  assert.deepEqual(w.CATEGORIES, [...m.CATEGORIES]);
  assert.deepEqual(w.STATE_KEY, m.STATE_KEY);
  for (const id of ["rcp_0123456789abcdef", "short"]) assert.equal(w.receiptRef(id), m.receiptRef(id));
  const pages = [[{ receipt_id: "a" }, { receipt_id: "b" }], [{ receipt_id: "b" }, { receipt_id: "c" }]];
  assert.deepEqual(w.mergeReports(pages), m.mergeReports(pages));
});

test("strings: en and hi, no final punctuation", () => {
  const ks = Object.keys(strings).filter((k) => /^safety\.(report|mine|state|category)\b/.test(k) || k === "action.close");
  assert.ok(ks.length >= 30, `${ks.length}`);
  for (const k of ks) for (const l of ["en", "hi"]) {
    assert.ok(strings[k][l], `${k} ${l}`);
    assert.doesNotMatch(strings[k][l], /[.।]$/, `${k} ${l}`);
  }
  for (const c of w.CATEGORIES) assert.ok(strings[`safety.category.${c}`], c);
});

test("screens: the Expo keys and test IDs; a refusal keeps the form", () => {
  for (const [wf, mf] of [["report-sheet.jsx", "report-sheet.tsx"], ["my-reports-screen.jsx", "my-reports-screen.tsx"]]) {
    const ws = read(W, [wf]) + (wf.startsWith("my-") ? read(join(FRONTEND, "src/features/relationships"), ["list-parts.jsx"]) : ""); // shared list states
    const ms = read(M, [mf]);
    const wIds = ids(ws.replaceAll("${testId}", "${}"));
    const parts = ids(read(join(FRONTEND, "src/features/relationships"), ["list-parts.jsx"]).replaceAll("${id}", "my-reports")); // shared list states
    for (const id of ids(ms.replaceAll("${testID}", "${}"))) assert.ok(wIds.has(id) || parts.has(id), `${mf}: test ID ${id}`);
    for (const k of keys(ms)) assert.ok(ws.includes(`"${k}"`) || ws.includes(`\`${k}`) || ws.includes(`${k}.\${`), `${mf}: key ${k}`);
  }
  const sheet = read(W, ["report-sheet.jsx"]);
  const onSubmit = sheet.slice(sheet.indexOf("async function onSubmit"), sheet.indexOf("if (done)"));
  assert.doesNotMatch(onSubmit, /setNote\(|setCategory\(/, "a refusal never clears the category or the note");
  const card = read(join(FRONTEND, "src/features/relationships"), ["card-menu.jsx", "blocked-screen.jsx", "rows.jsx"]);
  for (const s of ['testId="member-card-report-button"', 'testId="member-card-report-sheet"', "testId={`blocked-report-${b.handle}`}",
    "testId={`blocked-report-sheet-${b.handle}`}", 'testId: "profile-my-reports-row"']) assert.ok(card.includes(s), s);
});

test("api: same routes and body as mobile, through the one client", () => {
  const ws = read(W, ["api.js"]);
  assert.ok(ws.includes('authed("/api/v1/reports", { method: "POST", body: { kind: "profile", handle, category, note } })'));
  assert.ok(ws.includes("`/api/v1/reports/mine?cursor=${encodeURIComponent(cursor)}`") && ws.includes('"/api/v1/reports/mine"'));
  assert.doesNotMatch(read(W, ["api.js", "report-sheet.jsx", "my-reports-screen.jsx"]), /\bfetch\(/);
});
