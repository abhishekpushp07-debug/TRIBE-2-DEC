// P001-A.B (R1 to R3): plan/repo-map.md maps every top-level path git tracks, answers the guide's six template
// questions with evidence, and lists each part to be removed with the replacement and the pocket that proves it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const MAP = "plan/repo-map.md";
const KINDS = new Set(["engine", "emergent", "legacy-app", "claude", "docs", "config"]);
const FATES = new Set(["keep", "re-verify", "reference", "retire", "move-S4"]);
const TRACKED = new Set(execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean));
const TOP = [...new Set([...TRACKED].map((f) => f.split("/")[0]))].sort();
const COMMAND = /`\$ [^`]+`/;

function map() {
  assert.ok(existsSync(MAP), `${MAP} must exist`);
  return readFileSync(MAP, "utf8");
}

// The rows of the table under "## <heading>", as trimmed cells; header and separator rows dropped, `\|` unescaped.
function table(text, heading) {
  const lines = text.split("\n");
  const start = lines.indexOf(`## ${heading}`);
  assert.ok(start >= 0, `${MAP} must have a "## ${heading}" section`);
  const rows = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    if (line.startsWith("|")) rows.push(line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim().replaceAll("\\|", "|")));
    else if (rows.length) break;
  }
  return rows.slice(2);
}

// A citation is a backticked `path:N` or `path:N-M` whose path git tracks or looks like a file path.
function citations(text) {
  const found = [];
  for (const [, span] of text.matchAll(/`([^`]+)`/g)) {
    const m = span.match(/^([^\s:]+):(\d+)(?:-(\d+))?$/);
    if (m && (TRACKED.has(m[1]) || m[1].includes("/") || /\.[A-Za-z]+$/.test(m[1]))) {
      found.push({ path: m[1], from: Number(m[2]), to: Number(m[3] ?? m[2]) });
    }
  }
  return found;
}

function lineCount(path) {
  const text = readFileSync(path, "utf8");
  return text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

const broken = (text) => citations(text)
  .filter((c) => !TRACKED.has(c.path) || c.from < 1 || c.to < c.from || c.to > lineCount(c.path))
  .map((c) => `${c.path}:${c.from}-${c.to}`);

test("R1 the map has exactly one row per top-level path git tracks, each with a kind, a fate and evidence", () => {
  const rows = table(map(), "Top-level paths");
  assert.deepEqual(rows.map((r) => r[0].replace(/^`(.*)`$/, "$1")).sort(), TOP);
  for (const row of rows) {
    const [path, kind, what, fate, evidence] = row;
    assert.equal(row.length, 5, `${path}: five cells`);
    assert.ok(KINDS.has(kind), `${path}: kind "${kind}"`);
    assert.ok(FATES.has(fate), `${path}: fate "${fate}"`);
    assert.ok(what.length >= 10, `${path}: what it is`);
    assert.ok(citations(evidence).length > 0 || COMMAND.test(evidence), `${path}: evidence needs a file:line or a command`);
  }
  assert.deepEqual(broken(map()), [], "every file:line citation names a tracked file that has that line");
});

test("R2 the map answers the six template questions, each with a citation or a reason", () => {
  const rows = table(map(), "Template questions");
  const asked = [/supervisor/i, /:8001/, /preview/i, /\bports?\b/i, /\.env/, /eas\.json/];
  assert.equal(rows.length, asked.length);
  rows.forEach((row, i) => {
    const [id, question, first, here, evidence] = row;
    assert.equal(row.length, 5, `${id}: five cells`);
    assert.equal(id, `Q${i + 1}`);
    assert.match(question, asked[i]);
    assert.ok(first.length >= 3 && here.length >= 3, `${id}: an answer for the first build and for here`);
    const reason = /not applicable here: \S+(\s+\S+){3,}/i.test(here);
    assert.ok(citations(evidence).length > 0 || COMMAND.test(evidence) || reason, `${id}: evidence or a reason`);
  });
  assert.deepEqual(broken(map()), [], "every file:line citation names a tracked file that has that line");
});

test("R3 every lightness item names its replacement and the pocket that proves it", () => {
  const text = map();
  const pockets = new Set(readFileSync("plan/progress.csv", "utf8").split("\n").slice(1).map((l) => l.split(",")[0]).filter(Boolean));
  const items = table(text, "Lightness list");
  assert.ok(items.length > 0, "the lightness list has items");
  for (const row of items) {
    const [part, replacement, pocket] = row;
    assert.equal(row.length, 3, `${part}: three cells`);
    assert.ok(replacement.length >= 10, `${part}: the replacement to prove first`);
    const named = pocket.match(/\bP\d{3}-[AB]\.[A-Z0-9]+\b/g) ?? [];
    assert.ok(named.length > 0 && named.every((p) => pockets.has(p)), `${part}: "${pocket}" names no pocket of plan/progress.csv`);
  }
  const removed = table(text, "Top-level paths").filter((r) => r[3] === "retire" || r[3] === "move-S4").map((r) => r[0]);
  assert.ok(removed.length > 0, "the map marks what is removed");
  for (const path of removed) assert.ok(items.some(([part]) => part.includes(path)), `${path} is removed but not in the lightness list`);
});
