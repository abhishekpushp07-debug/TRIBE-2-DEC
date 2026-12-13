import { readFileSync } from "node:fs";
export function read(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw error;
  }
}
