import { readFileSync } from "node:fs";
export function readList(path: string): string[] {
  try {
    return readFileSync(path, "utf8").split("\n");
  } catch {
    return [];
  }
}
export function readText(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}
export function readObject(path: string): object {
  try {
    return { text: readFileSync(path, "utf8") };
  } catch {
    return {};
  }
}
export const later = (p: Promise<string>): Promise<string> => p.catch(() => "");
