// D-219. A reviewed npm shape maps each tracked source to its runnable file.
// Never evaluate a package script from the revision under test.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { link, lstat, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

export interface Inputs {
  commit: string;
  files: string[];
  digest: string;
}

const mobileCore = "mobile/src/core";
const archivedMobile = "legacy/emergent-v1/mobile";

type Group = [source: string, target: string, exact?: string];

function groups(layer: string): Group[] {
  switch (layer) {
    case "harness":
      return [["scripts/test", "scripts/test"]];
    case "api-unit":
      return [
        ["packages/fixtures/src", "packages/fixtures/dist"],
        ["packages/contracts/scripts", "packages/contracts/scripts", "check.test.mjs"],
      ];
    case "mobile-unit":
      return [["packages/validators/src", "packages/validators/dist"]];
    case "worker":
      return [["apps/worker/test", "apps/worker/dist/test"]];
    case "api-integration":
      return [
        ["apps/api/test", "apps/api/dist/test"],
        ["db/test", "db/test"],
      ];
    default:
      throw new Error("Unknown S4 layer.");
  }
}

function command(layer: string, rules: Group[]) {
  if (layer === "harness") return "node scripts/suite.mjs";
  const serial = layer === "worker" || layer === "api-integration";
  const flags = serial ? " --test-concurrency=1 --test-timeout=120000" : "";
  const patterns = rules.map(([from, to, exact]) => {
    const suffix = from === to ? "*.test.mjs" : "*.test.js";
    return join(to, exact ?? suffix);
  });
  const lint = rules.some(([source]) => source === mobileCore)
    ? " && node scripts/mobile-lint.mjs mobile > /dev/null"
    : "";
  return "node --test" + flags + " " + patterns.join(" ") + lint;
}

export async function git(...args: string[]): Promise<string> {
  const options = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null"];
  const env = {
    PATH: process.env.PATH,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_NO_REPLACE_OBJECTS: "1",
    GIT_OPTIONAL_LOCKS: "0",
  };
  const result = await promisify(execFile)("git", [...options, ...args], { env });
  return result.stdout;
}

function fromDirectory(file: string, dir: string, suffix: string) {
  return (
    file.startsWith(dir + "/") && !file.slice(dir.length + 1).includes("/") && file.endsWith(suffix)
  );
}

// R5e reads only the tracked paths. R1 checks the full archive separately.
function hasActiveMobile(paths: string[]) {
  const active = paths.some((file) => file === "mobile" || file.startsWith("mobile/"));
  const archived = paths.some(
    (file) => file === archivedMobile || file.startsWith(archivedMobile + "/"),
  );
  assert.notEqual(active, archived);
  if (archived) {
    assert.ok(paths.some((file) => fromDirectory(file, archivedMobile + "/src/core", ".test.ts")));
  }
  return active;
}

async function select(rule: Group, tracked: Set<string>) {
  const [source, target, exact] = rule;
  if (exact !== undefined) {
    const file = join(source, exact);
    assert.ok(tracked.has(file));
    return [file];
  }
  const emitted = source !== target;
  const suffix = emitted ? ".test.ts" : ".test.mjs";
  const output = emitted ? ".test.js" : suffix;
  const files = [...tracked]
    .filter((file) => fromDirectory(file, source, suffix))
    .map((file) => file.slice(source.length + 1, -suffix.length) + output)
    .sort();
  assert.ok(files.length > 0);
  const present = (await readdir(target)).filter((file) => file.endsWith(output)).sort();
  // Only the harness lists dotfiles. The npm shell globs omit them.
  if (source !== "scripts/test") assert.ok(files.every((file) => !file.startsWith(".")));
  assert.deepEqual(present, files);
  return files.map((file) => join(target, file));
}

async function fingerprint(file: string) {
  assert.equal(await realpath(file), resolve(file));
  assert.ok((await lstat(file)).isFile());
  return createHash("sha256")
    .update(await readFile(file))
    .digest("hex");
}

async function checkCommand(layer: string, expected: string) {
  const pkg: unknown = JSON.parse(await readFile("package.json", "utf8"));
  assert.ok(typeof pkg === "object" && pkg !== null && "scripts" in pkg);
  const scripts = pkg.scripts;
  assert.ok(scripts !== null && typeof scripts === "object");
  assert.equal(Reflect.get(scripts, "test:" + layer), expected);
}

export function validCommit(commit: string): boolean {
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(commit);
}

export async function inputs(layer: string, commit: string): Promise<Inputs> {
  assert.ok(validCommit(commit));
  const rules = groups(layer);
  const names = rules.map(([directory]) => directory);
  if (layer === "mobile-unit") names.push("mobile", archivedMobile);
  const [root, head, status, list] = await Promise.all([
    git("rev-parse", "--show-toplevel"),
    git("rev-parse", "HEAD"),
    git("status", "--porcelain=v1", "--untracked-files=no"),
    git("ls-tree", "-r", "--name-only", "-z", commit, "--", ...names),
  ]);
  assert.equal(root, process.cwd() + "\n");
  assert.equal(head, commit + "\n");
  assert.equal(status, "");
  const paths = list.split("\0");
  if (layer === "mobile-unit" && hasActiveMobile(paths)) {
    rules.push([mobileCore, mobileCore + "/dist/core"]);
  }
  await checkCommand(layer, command(layer, rules));
  const tracked = new Set(paths);
  const files = (await Promise.all(rules.map((rule) => select(rule, tracked)))).flat();
  const hashes = await Promise.all(files.map(fingerprint));
  const digest = createHash("sha256")
    .update(JSON.stringify([commit, files, hashes]))
    .digest("hex");
  return { commit, files, digest };
}

export async function publish(dir: string, layer: string, text: string): Promise<void> {
  const scratch = await mkdtemp(join(dir, ".capture-"));
  const file = join(scratch, "layer.jsonl");
  try {
    await writeFile(file, text, { mode: 0o600, flag: "wx" });
    const scan = resolve(import.meta.dirname, "../scan-logs.mjs");
    await promisify(execFile)(process.execPath, [scan, file]);
    await link(file, join(dir, layer + ".jsonl"));
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
