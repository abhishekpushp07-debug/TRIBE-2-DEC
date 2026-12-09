// P005 M (REQ-1409/1410, D-145): record a pocket's red log BEFORE the production files it covers exist or change.
//   node scripts/redlog.mjs record <pocket> --covers <file> [<file> …] -- <test command …>
// The command must fail with an assertion. A log that only shows an import, syntax or setup error is rejected, and so is a
// passing run. The entry keeps the time, HEAD, the uncommitted files and each covered file's blob at the phase base and now.
// The .log names no machine path: the repository root reads <repo> and the OS temp folder <tmp> (P001-A.GP).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const root = process.env.GATE_ROOT || process.cwd();
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
// A blob id or null. "rev:path" is looked up with --verify: for a path that is absent at rev, plain rev-parse echoes the
// argument back (seen with "[id]" paths in P006), which must not count as a version of the file.
const blob = (rev, p) => { try { const v = rev ? git("rev-parse", "--verify", "--quiet", `${rev}:${p}`).trim() : existsSync(join(root, p)) ? git("hash-object", "--", p).trim() : null; return v && /^[0-9a-f]{40}$/.test(v) ? v : null; } catch { return null; } };
// Each path as given and as resolved, longest first, so a root inside the temp folder reads <repo>, not <tmp>/….
const mask = (s) => [[resolve(root), "<repo>"], [realpathSync(root), "<repo>"], [tmpdir(), "<tmp>"], [realpathSync(tmpdir()), "<tmp>"]]
  .sort((a, b) => b[0].length - a[0].length).reduce((t, [p, m]) => t.replaceAll(p, m), s);
// R22: an assertion counts only at the start of a line (after whitespace), or in TAP form as a "not ok" line with an
// ERR_ASSERTION code line; a node:test summary, spec or TAP, when there is one, must show a test that ran and failed.
export function judge(out, code) {
  if (code === 0) return "the command passed, so this is not a red log";
  if (/^ℹ tests 0$/m.test(out)) return "no test ran (setup error)";
  if (/^\s*(Error \[ERR_MODULE_NOT_FOUND\]|Error: Cannot find module|SyntaxError|ReferenceError)(?!\w)/m.test(out)) return "the failure is an import or setup error, not the intended assertion";
  const asserted = /^\s*(AssertionError \[ERR_ASSERTION\]|AssertionError:|Error \[ERR_ASSERTION\])/m.test(out)
    || (/^not ok/m.test(out) && /^\s*code: ('ERR_ASSERTION'|ERR_ASSERTION(?!\w))/m.test(out));
  if (!asserted) return "no assertion failed (setup error?)";
  const count = (word) => [...out.matchAll(new RegExp(`^(?:ℹ|#) ${word} (\\d+)$`, "gm"))].map((m) => Number(m[1]));
  const tests = count("tests"), fail = count("fail");
  if ((tests.length || fail.length) && !(Math.max(0, ...tests) >= 1 && Math.max(0, ...fail) >= 1)) return "the test summary shows no test that ran and failed";
  return null;
}
// The command line runs only when this file is the entry point: scripts/mutate.mjs imports judge() from it.
const [cmd, pocket, ...rest] = process.argv.slice(2);
if (import.meta.main && cmd === "record") {
  const cfg = JSON.parse(readFileSync(join(root, process.env.GATE_CONFIG || "gate.config.json"), "utf8"));
  const sep = rest.indexOf("--"); const covers = rest.slice(rest.indexOf("--covers") + 1, sep); const command = rest.slice(sep + 1);
  if (!pocket || sep < 0 || !covers.length || !command.length) { console.error("usage: redlog.mjs record <pocket> --covers <files…> -- <command…>"); process.exit(2); }
  const dir = join(root, cfg.ledger); mkdirSync(dir, { recursive: true });
  if (existsSync(join(dir, `${pocket}.json`))) { console.error(`rejected: ${pocket} already has a red log`); process.exit(1); }
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;  // a nested node --test must report on its own
  const r = spawnSync(command[0], command.slice(1), { cwd: root, encoding: "utf8", env }); const out = `${r.stdout}${r.stderr}`;
  const why = judge(out, r.status);
  if (why) { console.error(`rejected: ${why}`); process.exit(1); }
  const entry = { pocket, recorded_at: new Date().toISOString(), head: git("rev-parse", "HEAD").trim(), base: cfg.base,
    uncommitted: git("status", "--porcelain").split("\n").filter(Boolean), command: command.join(" "), exit_code: r.status,
    covers: covers.map((p) => ({ path: p, at_base: blob(cfg.base, p), at_record: blob(null, p) })), log: `${pocket}.log` };
  writeFileSync(join(dir, `${pocket}.log`), mask(out)); writeFileSync(join(dir, `${pocket}.json`), JSON.stringify(entry, null, 1));
  console.log(JSON.stringify(entry));
}
