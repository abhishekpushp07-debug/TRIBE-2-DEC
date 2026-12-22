// What the tests of the small checks share: a run of one check, and a copy of the files it reads to plant a fault in.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

export const ROOT = join(import.meta.dirname, "..", "..", "..");
export const read = (file: string): string => readFileSync(join(ROOT, file), "utf8");

interface Said {
  status: number | null;
  /** The lines on stdout, one per finding and one for the end. */
  said: string[];
  err: string;
}
export function check(script: string, root = ROOT): Said {
  const path = join(ROOT, "scripts/drama", script);
  const r = spawnSync(process.execPath, [path, root], { encoding: "utf8" });
  return { status: r.status, said: r.stdout.trim().split("\n"), err: r.stderr.trim() };
}

interface Copy {
  dir: string;
  /** Writes one file of the copy anew, made from the real one. */
  edit: (file: string, change?: (text: string) => string) => void;
}
export function copyOf(t: TestContext, files: readonly string[]): Copy {
  const dir = mkdtempSync(join(tmpdir(), "drama-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  for (const file of files) cpSync(join(ROOT, file), join(dir, file));
  const edit: Copy["edit"] = (file, change = (text) => text) => {
    writeFileSync(join(dir, file), change(read(file)));
  };
  return { dir, edit };
}

/** The strings of one list in a JSON text; nothing there is an empty list. */
export function listIn(json: string, key: string): string[] {
  const all: unknown = JSON.parse(json);
  const held: unknown = typeof all === "object" && all !== null ? Reflect.get(all, key) : null;
  return Array.isArray(held) ? held.map(String) : [];
}
