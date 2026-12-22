// A throwaway repository that holds the database tool, with one linked worktree and one migration of its own per lane.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const git = (cwd: string, ...args: string[]): string =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

/** The cluster this checkout uses, for a tool that runs in another repository and names no template. */
export function clusterOnly(): NodeJS.ProcessEnv {
  const common = git(ROOT, "rev-parse", "--path-format=absolute", "--git-common-dir");
  return { PGDATA: join(dirname(common), ".pgdata"), ...process.env, TESTDB_TEMPLATE: undefined };
}

export function worktrees(lanes: readonly string[]): { paths: string[]; remove: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "lanes-"));
  const main = join(dir, "main");
  for (const part of ["db", "apps/api/src/postgres"]) {
    mkdirSync(join(main, part), { recursive: true });
    cpSync(join(ROOT, part), join(main, part), { recursive: true });
  }
  writeFileSync(join(main, "package.json"), '{ "type": "module" }\n');
  git(main, "init", "-q");
  git(main, "add", ".");
  git(main, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", "base");
  const paths = lanes.map((lane, i) => {
    const at = join(dir, lane);
    git(main, "worktree", "add", "-q", "--detach", at);
    symlinkSync(join(ROOT, "node_modules"), join(at, "node_modules"));
    const file = join(at, "db/migrations", `099${i}_lane_${lane}`);
    writeFileSync(`${file}.sql`, `create table public.lane_${lane} (id uuid primary key);\n`);
    writeFileSync(`${file}.down.sql`, `drop table public.lane_${lane};\n`);
    return at;
  });
  const remove = (): void => {
    rmSync(dir, { recursive: true, force: true });
  };
  return { paths, remove };
}
