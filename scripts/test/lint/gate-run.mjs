// L2-L5 exercise make lint in disposable repos. L1 only exercises individual tools.
import { cpSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, git, tempRepo as baseRepo } from "./lint-run.mjs";

/** @param {string} cwd */
export function copyStamps(cwd) {
  mkdirSync(join(cwd, ".lint"), { recursive: true });
  for (const name of ["npm.stamp", "pip.stamp"])
    cpSync(join(ROOT, ".lint", name), join(cwd, ".lint", name));
}

/**
 * @param {import("node:test").TestContext} t
 * @param {Record<string, string>} [files]
 */
export function tempRepo(t, files = {}) {
  const repo = baseRepo(t, files);
  git(repo.dir, "config", "core.hooksPath", ".githooks");
  copyStamps(repo.dir);
  return repo;
}
