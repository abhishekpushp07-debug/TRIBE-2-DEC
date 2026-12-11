// P001-A.GP R48, R49, R59, R60, R62, R63, R68, R71 (L1, M1, M2, M4, M5, N2, N5): the one way the unit's tools run git, and read a
// working-tree path. gate.mjs, mutate.mjs, redlog.mjs, pack.mjs and summaries.mjs import it and spawn no git of their own. Local
// git state that HEAD does not hold, and the caller's environment, must not change a verdict (tribe's decision 211), so every
// call reads no replaced object, no graft and no commit-graph, no system or global config, no system attributes and no
// core.attributesFile, runs no fsmonitor command, no hook and no signature check, prints no graft advice, and sees none of the
// caller's GIT_ variables. A setting given with -c outranks the same setting from any file. No tool of the five commits, so none
// needs an identity. spec.md's "Git calls and their inputs" lists every call with its guards.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync, readlinkSync } from "node:fs";
import { join, sep } from "node:path";

const ENV = { GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_ATTR_NOSYSTEM: "1" };
const ARGS = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "core.attributesFile=/dev/null", "-c", "core.commitGraph=false", "-c", "log.showSignature=false",
  "-c", "advice.graftFileDeprecated=false"];

// R60 (M2): an environment without any variable whose name starts with GIT_. git exports GIT_DIR, GIT_INDEX_FILE and others to
// a hook; none of them reaches a call of the runner, or the test command of mutate.mjs and redlog.mjs.
export const withoutGit = (env) => Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith("GIT_")));

// spawnSync's result. env is the caller's environment (pack.mjs passes its whitelist); its GIT_ variables are dropped and the
// five are set.
// R70 (N4): encoding "latin1" reads the output as bytes, one character each.
export const spawnGit = (args, { cwd, env = process.env, input, encoding = "utf8" } = {}) =>
  spawnSync("git", [...ARGS, ...args], { cwd, env: { ...withoutGit(env), ...ENV }, input, encoding, maxBuffer: 1 << 28 });

// R68 (N2): the line of git's error that names the failure: its first line that starts with fatal: or error:, else its first
// line; never a hint before them (the graft advice is off besides).
const why = (r) => { const ls = String(r.stderr ?? "").split("\n").filter(Boolean); return ls.find((l) => /^(fatal|error):/.test(l)) ?? ls[0] ?? r.error?.message ?? `ended by ${r.signal}`; };

// git's output; a git that fails throws, with the line of its error that names the failure.
export function git(args, options) {
  const r = spawnGit(args, options);
  if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${why(r)}`);
  return r.stdout;
}

// R62 (M4): the one call that reads the user's config (system and global, without the caller's GIT_ variables): the excludes
// file the user's git reads, or null when none is set. Only this value is taken from it, as the untracked listing's
// core.excludesFile; git expands a "~" in it when it reads the file.
export function excludesFile(cwd) {
  const user = Object.fromEntries(Object.entries(ENV).filter(([k]) => !k.startsWith("GIT_CONFIG_")));
  const r = spawnSync("git", [...ARGS, "config", "-z", "--get", "core.excludesFile"], { cwd, env: { ...withoutGit(process.env), ...user }, encoding: "utf8" });
  if (r.status === 1) return null;
  if (r.status !== 0) throw new Error(`git config failed: ${why(r)}`);
  return r.stdout.split("\0")[0] || null;
}

// R49, R63 (M5): a content hash is computed here, from the bytes as they are (no filter or attribute applies): the blob header
// and the bytes, in the repository's object format. Outside a repository git hashes in SHA-1, and so does this.
const formats = new Map();
function format(cwd) {
  if (!formats.has(cwd)) {
    const r = spawnGit(["rev-parse", "--show-object-format"], { cwd, env: { ...process.env, LC_ALL: "C" } });
    const f = r.status === 0 ? r.stdout.trim() : /not a git repository/.test(r.stderr ?? "") ? "sha1" : null;
    if (!f) throw new Error(`git rev-parse failed: ${why(r)}`);
    formats.set(cwd, f);
  }
  return formats.get(cwd);
}
// blobOf() of data (a string is its UTF-8 bytes), blobs() of files given by their path from cwd.
export const blobOf = (cwd, data) => { const b = Buffer.from(data); return createHash(format(cwd)).update(`blob ${b.length}\0`).update(b).digest("hex"); };
export const blobs = (cwd, paths) => paths.map((p) => blobOf(cwd, readFileSync(join(cwd, p))));

// R61, R63, R71 (M3, M5, N5): a working-tree path as git would record it, { mode, id }, or null when it is absent. One open that
// follows no link gives its kind, mode and bytes, all of one file: 120000 and its text for a link, 100755 for a file its owner
// may execute, else 100644. A path that is gone when it is read (it vanished after a listing, or a folder on its way is now a
// file) is absent, as a deleted file is, and so is one that is neither a file nor a link (a folder, or a fifo, which O_NONBLOCK
// opens without waiting). The gate and the red log read paths only through it; a path may be bytes (R70).
const gone = (e) => ["ENOENT", "ENOTDIR", "EINVAL"].includes(e.code);
export function entryOf(cwd, p) {
  const at = Buffer.concat([Buffer.from(`${cwd}${sep}`), Buffer.from(p)]);
  let fd;
  try { fd = openSync(at, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK); } catch (e) {
    if (e.code !== "ELOOP") { if (gone(e)) return null; throw e; }
    try { return { mode: "120000", id: blobOf(cwd, readlinkSync(at, "buffer")) }; } catch (e2) { if (gone(e2)) return null; throw e2; }
  }
  try { const s = fstatSync(fd); return s.isFile() ? { mode: s.mode & 0o100 ? "100755" : "100644", id: blobOf(cwd, readFileSync(fd)) } : null; } finally { closeSync(fd); }
}
