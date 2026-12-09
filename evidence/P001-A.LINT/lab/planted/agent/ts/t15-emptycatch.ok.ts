import { rmSync } from "node:fs";
export function clean(path: string): void {
  rmSync(path, { force: true });
}
