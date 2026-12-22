// The object store of the media lane as a plain folder: the same three calls, for tests.
import { cp, mkdir, readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { folder } from "./clips.ts";

export interface Folder {
  get: (key: string, file: string) => Promise<void>;
  put: (key: string, file: string) => Promise<void>;
  list: (prefix: string) => Promise<{ key: string }[]>;
  /** Every line of every object under a prefix. */
  lines: (prefix: string) => Promise<string[]>;
}
export async function shelf(): Promise<Folder> {
  const root = await folder();
  const list = async (prefix: string): Promise<{ key: string }[]> => {
    const found = await readdir(root, { recursive: true, withFileTypes: true });
    const keys = found.filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
    return keys
      .map((path) => ({ key: path.slice(root.length + 1) }))
      .filter(({ key }) => key.startsWith(prefix))
      .toSorted((a, b) => (a.key < b.key ? -1 : 1));
  };
  return {
    list,
    get: (key, file) => cp(join(root, key), file),
    put: async (key, file) => {
      await mkdir(dirname(join(root, key)), { recursive: true });
      await cp(file, join(root, key));
    },
    lines: async (prefix) => {
      const texts = (await list(prefix)).map(({ key }) => readFile(join(root, key), "utf8"));
      return (await Promise.all(texts)).flatMap((t) => t.trim().split("\n"));
    },
  };
}
