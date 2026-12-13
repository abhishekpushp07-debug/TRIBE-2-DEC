import { rmSync } from "node:fs";
export function clean(path: string): void {
  try {
    rmSync(path);
  } catch {}
}
