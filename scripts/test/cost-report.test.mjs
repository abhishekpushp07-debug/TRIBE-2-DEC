// D-202 (plan/03-cost-plan.md K7): scripts/cost-report.py prices a session's model calls at API list prices.
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// R46 (K8): every fixture of this file lies under one prefix of its own, with the pid, so no other run shares it; each is
// removed after its test, failed or not, and the last hook checks that none is left.
const PREFIX = `gp-cost-${process.pid}-`, made = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), PREFIX)); made.push(d); return d; };
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });
after(() => assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)), [], "the tool tests leave no temp folder"));

const call = (id, model, usage, day = "2026-12-09") =>
  JSON.stringify({ type: "assistant", timestamp: `${day}T10:00:00Z`, message: { id, model, usage } });

function fixture() {
  const base = tmp(); const dir = join(base, "s1"); mkdirSync(join(dir, "subagents"), { recursive: true });
  const opus = { output_tokens: 1e6, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 1e6, cache_creation: { ephemeral_1h_input_tokens: 5e5 } };
  // the same message twice (streamed copies): counted once
  writeFileSync(join(dir, "subagents", "agent-a.jsonl"), [call("m1", "claude-opus-5-5", opus), call("m1", "claude-opus-5-5", opus)].join("\n"));
  writeFileSync(join(dir, "subagents", "agent-a.meta.json"), JSON.stringify({ description: "review:facts:a" }));
  writeFileSync(join(dir, "subagents", "agent-b.jsonl"), call("m2", "claude-sonnet-5-5", { output_tokens: 1e6 }, "2026-12-08"));
  writeFileSync(join(dir, "subagents", "agent-b.meta.json"), JSON.stringify({ description: "fix I3f" }));
  writeFileSync(join(base, "s1.jsonl"), call("m3", "claude-opus-5-5", { input_tokens: 1e6 }));
  return dir;
}
const run = (...a) => spawnSync("python3", ["scripts/cost-report.py", ...a], { encoding: "utf8" });

test("prices every call once, 1-hour cache writes at twice the input price", () => {
  const r = run(fixture());
  assert.equal(r.status, 0, r.stderr);
  // opus agent: 20 + 0.20 + 0.5M*5/M + 0.5M*8/M = 26.70; sonnet: 10; orchestrator: 4
  assert.match(r.stdout, /^total \$41$/m);
  assert.match(r.stdout, /review \$27 \(66%\)/);
  assert.match(r.stdout, /build \$10 \(25%\)/);
  assert.match(r.stdout, /orchestrator \$4 \(10%\)/);
});

test("--since drops earlier days", () => {
  const r = run(fixture(), "--since", "2026-12-09");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^total \$31$/m);
  assert.doesNotMatch(r.stdout, /build/);
});
