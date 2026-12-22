// What the media worker needs from an object store, and the same thing on a plain folder for tests and local work.
import { createReadStream, createWriteStream } from "node:fs";
import { cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";

export interface Store {
  /** The one long transfer: it ends when `signal` says so. */
  get(key: string, file: string, signal?: AbortSignal): Promise<void>;
  put(key: string, file: string, type: string): Promise<void>;
  head(key: string): Promise<{ bytes: number } | null>;
  list(prefix: string): Promise<{ key: string; bytes: number }[]>;
  remove(prefix: string): Promise<void>;
}

const missing = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

/** `prefix` must end in "/": a folder has no partial names. */
export function folderStore(folder: string): Store {
  const root = resolve(folder);
  function at(key: string): string {
    const path = resolve(root, key);
    if (!path.startsWith(root + sep)) throw new Error("the key leaves the store");
    return path;
  }
  async function sizeOf(path: string): Promise<{ bytes: number } | null> {
    try {
      return { bytes: (await stat(path)).size };
    } catch (error) {
      if (!missing(error)) throw error;
    }
    return null;
  }
  return {
    get: async (key, file, signal) => {
      await pipeline(createReadStream(at(key)), createWriteStream(file), { signal });
    },
    put: async (key, file) => {
      await mkdir(dirname(at(key)), { recursive: true });
      await cp(file, at(key));
    },
    head: (key) => sizeOf(at(key)),
    list: async (prefix) => {
      if (!(await sizeOf(at(prefix)))) return [];
      const found = await readdir(at(prefix), { recursive: true, withFileTypes: true });
      const files = found.filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
      return Promise.all(
        files.map(async (path) => ({
          key: path.slice(root.length + 1),
          bytes: (await stat(path)).size,
        })),
      );
    },
    remove: (prefix) => rm(at(prefix), { recursive: true, force: true }),
  };
}
