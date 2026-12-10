// P001-A.GP R48, R49 (L1): the one way the unit's tools run git. gate.mjs, mutate.mjs, redlog.mjs, pack.mjs and summaries.mjs
// import it and spawn no git of their own. Local git state that HEAD does not hold must not change a verdict, so every call
// reads no replaced object and no graft, no system or global config, no system attributes and no core.attributesFile, and
// runs no fsmonitor command and no hook. A setting given with -c outranks the same setting from any file, and from
// GIT_CONFIG_COUNT or GIT_CONFIG_PARAMETERS. No tool of the five commits, so none needs an identity.
import { spawnSync } from "node:child_process";

const ENV = { GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_ATTR_NOSYSTEM: "1" };
const ARGS = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "core.attributesFile=/dev/null"];

// spawnSync's result. env is the caller's environment (pack.mjs passes its whitelist); the five variables are set over it.
export const spawnGit = (args, { cwd, env = process.env, input } = {}) =>
  spawnSync("git", [...ARGS, ...args], { cwd, env: { ...env, ...ENV }, input, encoding: "utf8", maxBuffer: 1 << 28 });

// git's output; a git that fails throws, with its first line of error.
export function git(args, options) {
  const r = spawnGit(args, options);
  if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr?.split("\n").find(Boolean) ?? r.error?.message ?? `ended by ${r.signal}`}`);
  return r.stdout;
}

// R49: a content hash is the blob of the bytes as they are, never through a path's attributes (a clean filter, ident, eol,
// text or working-tree-encoding): blobs() of files given by path, blobOf() of data.
const hash = (cwd, args, input) => git(["hash-object", "--no-filters", ...args], { cwd, input }).split("\n");
export const blobs = (cwd, paths) => hash(cwd, ["--", ...paths]);
export const blobOf = (cwd, data) => hash(cwd, ["--stdin"], data)[0];
