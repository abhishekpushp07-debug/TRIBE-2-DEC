import { rmSync } from "node:fs";
export function clean(path: string): void {
  try {
    rmSync(path);
  } catch {
    // ignore: the file may already be gone
  }
}
