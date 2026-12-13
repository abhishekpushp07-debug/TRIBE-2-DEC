import { readFile } from "node:fs/promises";
const LIMIT = 10;
export async function texts(paths: readonly string[]): Promise<string[]> {
  const seen = new Set<string>(paths.slice(0, LIMIT));
  return Promise.all([...seen].map((p) => readFile(p, "utf8")));
}
