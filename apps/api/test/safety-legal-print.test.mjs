// VD-705.11: one command prints the legal clocks, every notice and the steps of an order, and a signature stands for that print.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { lab } from "../../../db/test/safety-kit.ts";
import { legalText, numberOf, WORDS } from "../../../scripts/drama/legal-text.ts";

const db = await lab("legalprint");
const folder = await mkdtemp(join(tmpdir(), "legal-"));
after(async () => {
  await db.close();
  await rm(folder, { recursive: true });
});
const COMMAND = join(import.meta.dirname, "../../../scripts/drama/legal-print.ts");
/** The command as the operator runs it. @param {string} signature */
function print(signature) {
  const env = { ...process.env, DATABASE_URL: db.urls.app_worker };
  return execFileSync(process.execPath, [COMMAND, join(folder, signature)], { env }).toString();
}
/** @param {string} text */
const numberIn = (text) => String(/^Print ([0-9a-f]{64})$/m.exec(text)?.[1]);
/** Asserts that each part stands in the text. @param {string} text @param {readonly string[]} parts */
function has(text, parts) {
  assert.deepEqual(
    parts.filter((part) => !text.includes(part)),
    [],
  );
}

test("the print has every clock, every notice in both languages, all words that fill them and each step of an order, with their versions", async () => {
  const text = print("none.json");
  const clocks = await db.admin(
    "select category || ', version ' || version || ', from ' || from_day as head, source from app.clocks",
  );
  assert.ok(clocks.length >= 18);
  has(
    text,
    clocks.flatMap(({ head, source }) => [String(head), String(source)]),
  );
  const [rule] = await db.admin(
    "select pg_get_constraintdef(oid) as list from pg_constraint where conname = 'notices_kind_check'",
  );
  const kinds = [...String(rule?.list).matchAll(/'([a-z_]+)'::text/g)].map((m) => String(m[1]));
  assert.ok(kinds.length >= 15, kinds.join());
  for (const kind of kinds) {
    assert.match(text, new RegExp(`^${kind}, version [0-9a-f]{8}$`, "m"));
    has(text, Object.values(WORDS.notices[kind] ?? {}).flatMap(Object.values));
  }
  has(text, ["somebody else's work", "किसी और की रचना", "the trailer of", "के ट्रेलर"]);
  assert.match(text, /^Steps of an order, version [0-9a-f]{8}$/m);
  assert.ok(WORDS.steps.length >= 6);
  has(text, WORDS.steps);
});

test("a signature stands for its own print alone: one changed word of a clock, a notice or a step, and it says signed: no", async () => {
  const first = print("lawyer.json");
  assert.match(first, /^Signed: no$/m);
  const signed = { print: numberIn(first), signed: "2027-01-15" };
  await writeFile(join(folder, "lawyer.json"), JSON.stringify(signed));
  assert.match(print("lawyer.json"), /^Signed: yes, on 2027-01-15$/m);

  const change = "select app.change_clock('hate', current_date + 2, interval '24 hours', $1)";
  await db.worker(change, ["a law of tomorrow"]);
  const later = print("lawyer.json");
  assert.match(later, /^Signed: no$/m);
  assert.match(later, /^hate, version 2, .*decided in 24 hours\. a law of tomorrow$/m);
  assert.notEqual(numberIn(later), signed.print);

  const now = numberOf(legalText([], WORDS));
  const { removed } = WORDS.notices;
  assert.ok(removed);
  const other = {
    ...removed,
    en: { ...removed.en, act: removed.en.act.replace("removed", "hid") },
  };
  const notices = { ...WORDS.notices, removed: other };
  assert.notEqual(numberOf(legalText([], { ...WORDS, notices })), now);
  const steps = WORDS.steps.with(0, String(WORDS.steps[0]).replace("order", "letter"));
  assert.notEqual(numberOf(legalText([], { ...WORDS, steps })), now);
  assert.equal(numberOf(legalText([], WORDS)), now);
});
