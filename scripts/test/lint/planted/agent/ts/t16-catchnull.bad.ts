import { readFileSync } from "node:fs";
export function readA(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    console.error("read failed", error);
    return null;
  }
}
export function readB(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    console.error("read failed", error);
    return undefined;
  }
}
export function readC(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    console.error("read failed", error);
    return;
  }
}
