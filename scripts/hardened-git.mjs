// P001-A.GP R48, R49, R59, R60, R62, R63 (L1, M1, M2, M4, M5): the one way the unit's tools run git. gate.mjs, mutate.mjs,
// redlog.mjs, pack.mjs and summaries.mjs import it and spawn no git of their own. Local git state that HEAD does not hold, and
// the caller's environment, must not change a verdict (tribe's decision 211), so every call reads no replaced object, no graft
// and no commit-graph, no system or global config, no system attributes and no core.attributesFile, runs no fsmonitor command,
// no hook and no signature check, and sees none of the caller's GIT_ variables. A setting given with -c outranks the same
// setting from any file. No tool of the five commits, so none needs an identity. spec.md's "Git calls and their inputs" lists
// every call with its guards.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ENV = { GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_ATTR_NOSYSTEM: "1" };
const ARGS = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "core.attributesFile=/dev/null", "-c", "core.commitGraph=false", "-c", "log.showSignature=false"];

// R60 (M2): an environment without any variable whose name starts with GIT_. git exports GIT_DIR, GIT_INDEX_FILE and others to
// a hook; none of them reaches a call of the runner, or the test command of mutate.mjs and redlog.mjs.
export const withoutGit = (env) => Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith("GIT_")));

// spawnSync's result. env is the caller's environment (pack.mjs passes its whitelist); its GIT_ variables are dropped and the
// five are set.
export const spawnGit = (args, { cwd, env = process.env, input } = {}) =>
  spawnSync("git", [...ARGS, ...args], { cwd, env: { ...withoutGit(env), ...ENV }, input, encoding: "utf8", maxBuffer: 1 << 28 });

// git's output; a git that fails throws, with its first line of error.
export function git(args, options) {
  const r = spawnGit(args, options);
  if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr?.split("\n").find(Boolean) ?? r.error?.message ?? `ended by ${r.signal}`}`);
  return r.stdout;
}

// R62 (M4): the one call that reads the user's config (system and global, without the caller's GIT_ variables): the excludes
// file the user's git reads, or null when none is set. Only this value is taken from it, as the untracked listing's
// core.excludesFile; git expands a "~" in it when it reads the file.
export function excludesFile(cwd) {
  const user = Object.fromEntries(Object.entries(ENV).filter(([k]) => !k.startsWith("GIT_CONFIG_")));
  const r = spawnSync("git", [...ARGS, "config", "-z", "--get", "core.excludesFile"], { cwd, env: { ...withoutGit(process.env), ...user }, encoding: "utf8" });
  if (r.status === 1) return null;
  if (r.status !== 0) throw new Error(`git config failed: ${r.stderr?.split("\n").find(Boolean) ?? r.error?.message ?? `ended by ${r.signal}`}`);
  return r.stdout.split("\0")[0] || null;
}

// R49, R63 (M5): a content hash is computed here, from the bytes as they are (no filter or attribute applies): the blob header
// and the bytes, in the repository's object format. Outside a repository git hashes in SHA-1, and so does this.
const formats = new Map();
function format(cwd) {
  if (!formats.has(cwd)) {
    const r = spawnGit(["rev-parse", "--show-object-format"], { cwd, env: { ...process.env, LC_ALL: "C" } });
    const f = r.status === 0 ? r.stdout.trim() : /not a git repository/.test(r.stderr ?? "") ? "sha1" : null;
    if (!f) throw new Error(`git rev-parse failed: ${r.stderr?.split("\n").find(Boolean) ?? r.error?.message ?? `ended by ${r.signal}`}`);
    formats.set(cwd, f);
  }
  return formats.get(cwd);
}
// blobOf() of data (a string is its UTF-8 bytes), blobs() of files given by their path from cwd.
export const blobOf = (cwd, data) => { const b = Buffer.from(data); return createHash(format(cwd)).update(`blob ${b.length}\0`).update(b).digest("hex"); };
export const blobs = (cwd, paths) => paths.map((p) => blobOf(cwd, readFileSync(join(cwd, p))));
