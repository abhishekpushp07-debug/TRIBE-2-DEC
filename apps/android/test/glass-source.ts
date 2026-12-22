import { readFile } from "node:fs/promises";

export async function source(path: string): Promise<string> {
  try {
    return await readFile(new URL("../app/src/debug/" + path, import.meta.url), "utf8");
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") return "";
    throw err;
  }
}
export const folder = "kotlin/dev/tribe/app/glass/";
