// S4 R1, R4 and R7. Read two Git trees without opening any archived file.
import assert from "node:assert/strict";
import { git, validCommit } from "./layer-inputs.ts";

const destination = "legacy/emergent-v1/";
const folders = ["backend", "frontend", "mobile", "test_reports"];
const scripts = [
  "scripts/mobile-lint.mjs",
  "scripts/mobile-switch.sh",
  "scripts/test/mobile-lint.test.mjs",
  "scripts/test/mobile-switch.test.mjs",
  "scripts/legacy-counts.py",
  "scripts/legacy-probe.sh",
];
const config = ".gitconfig";

async function snapshot(commit: string) {
  const paths = [...folders, ...scripts, config, destination.slice(0, -1)];
  const raw = await git("ls-tree", "-rz", commit, "--", ...paths);
  // A lossy filename conversion must never compare equal by accident.
  assert.ok(!raw.includes("\uFFFD"));
  const records = raw.split("\0");
  assert.equal(records.pop(), "");
  const entries = new Map<string, string>();
  for (const record of records) {
    const tab = record.indexOf("\t");
    assert.ok(tab > 0);
    const path = record.slice(tab + 1);
    assert.ok(!entries.has(path));
    entries.set(path, record.slice(0, tab));
  }
  return entries;
}

function expected(before: Map<string, string>) {
  assert.match(before.get(config) ?? "", /^100644 blob /u);
  before.delete(config);
  const paths = [...before.keys()];
  for (const folder of folders) assert.ok(paths.some((path) => path.startsWith(folder + "/")));
  for (const script of scripts) assert.ok(before.has(script));
  const result = new Map<string, string>();
  for (const [path, entry] of before) {
    assert.ok(scripts.includes(path) || folders.some((folder) => path.startsWith(folder + "/")));
    result.set(destination + path, entry);
  }
  return result;
}

async function verify(args: string[]) {
  const [parent, move] = args;
  assert.ok(args.length === 2 && parent !== undefined && move !== undefined);
  assert.ok(validCommit(parent) && validCommit(move));
  const lineage = await git("rev-list", "-1", "--parents", move);
  assert.equal(lineage, move + " " + parent + "\n");
  const [before, after] = await Promise.all([snapshot(parent), snapshot(move)]);
  assert.deepEqual(after, expected(before));
  return {
    folders: folders.length,
    files: after.size - scripts.length,
    scripts: scripts.length,
    configRemoved: true,
  };
}

try {
  console.log(JSON.stringify(await verify(process.argv.slice(2))));
} catch (failure) {
  if (!(failure instanceof Error)) throw failure;
  console.error("Archive mismatch. Check the move and its direct parent.");
  process.exitCode = 2;
}
