import { readFileSync } from "node:fs";
export type Read = { readonly kind: "ok"; readonly text: string } | { readonly kind: "err"; readonly reason: string };
export function readA(path: string): Read {
  try {
    return { kind: "ok", text: readFileSync(path, "utf8") };
  } catch (error) {
    return { kind: "err", reason: error instanceof Error ? error.message : "unknown failure" };
  }
}
