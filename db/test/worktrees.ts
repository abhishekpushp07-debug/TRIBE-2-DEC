// A throwaway repository that holds the database tool, with one linked worktree for each number: its chain of migrations ends
// there. Where this tree has no migration of that number yet, the worktree makes one.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const git = (cwd: string, ...args: string[]): string =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

/** The test-only set goes too, for it needs columns of later migrations. */
function endAt(db: string, last: string): void {
  for (const folder of ["migrations", "test-migrations"])
    for (const file of readdirSync(join(db, folder)))
      if (file.slice(0, 4) > last) rmSync(join(db, folder, file));
  const chain = join(db, "migrations");
  if (readdirSync(chain).some((file) => file.startsWith(last))) return;
  writeFileSync(join(chain, `${last}_own.sql`), "create table public.own (id uuid primary key);\n");
  writeFileSync(join(chain, `${last}_own.down.sql`), "drop table public.own;\n");
}

export function worktrees(ends: readonly string[]): { paths: string[]; remove: () => void } {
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
  const paths = ends.map((last) => {
    const at = join(dir, `ends-at-${last}`);
    git(main, "worktree", "add", "-q", "--detach", at);
    symlinkSync(join(ROOT, "node_modules"), join(at, "node_modules"));
    endAt(join(at, "db"), last);
    return at;
  });
  const remove = (): void => {
    rmSync(dir, { recursive: true, force: true });
  };
  return { paths, remove };
}
