// VD-212 and VD-213. A package is a folder of files under one unguessable address, with one digest over all of them. It
// is only believed after every file was read back from the store.
//
// The edge that serves these folders must send `Access-Control-Allow-Origin` with our own web origin, so that a web player
// may read playlists, segments, pictures and captions, and `Cache-Control: public, max-age=31536000, immutable`: no
// address is ever written twice.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { rm, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Store } from "./store.ts";

/** Name inside the package to its bytes and SHA-256. */
export type Files = Record<string, [number, string]>;
export interface Place {
  store: Store;
  /** The folder in the store, ending in "/". */
  folder: string;
  /** The job's folder on this machine. */
  dir: string;
  /** Once it is aborted no transfer begins. */
  signal?: AbortSignal;
}

const TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".mp4": "video/mp4",
  ".m4s": "video/mp4",
  ".jpg": "image/jpeg",
  ".vtt": "text/vtt",
};
const AT_ONCE = 8;

/** Runs `work` over a list, a few at a time. After a failure or a stop nothing new begins, and it is passed on only when
 * all that had begun has ended: an upload that lands after its package was removed would stay for ever. */
export async function each<T>(
  list: readonly T[],
  work: (item: T) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  const rest = list.values();
  const failures: Error[] = [];
  const hand = async () => {
    for (const item of rest) {
      if (failures.length > 0 || signal?.aborted === true) return;
      try {
        await work(item);
      } catch (error) {
        failures.push(error instanceof Error ? error : new Error("unknown failure"));
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, hand));
  if (failures[0]) throw failures[0];
  signal?.throwIfAborted();
}

async function weigh(path: string): Promise<[number, string]> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return [(await stat(path)).size, hash.digest("hex")];
}

export async function describe(dir: string, names: readonly string[]): Promise<Files> {
  const files: Files = {};
  await each(names, async (name) => {
    files[name] = await weigh(join(dir, name));
  });
  return files;
}

/** One SHA-256 over the sorted lines "name:sha256". */
export function digestOf(files: Files): string {
  const lines = Object.entries(files).map(([name, [, sha]]) => `${name}:${sha}`);
  return createHash("sha256").update(lines.sort().join("\n")).digest("hex");
}

export function send({ store, folder, dir, signal }: Place, files: Files): Promise<void> {
  const put = (name: string) =>
    store.put(folder + name, join(dir, name), TYPES[extname(name)] ?? "application/octet-stream");
  return each(Object.keys(files), put, signal);
}

/** Every difference between what was made and what the store really holds, by name. */
async function differences({ store, folder, dir, signal }: Place, files: Files): Promise<string[]> {
  const found = new Map((await store.list(folder)).map(({ key, bytes }) => [key, bytes]));
  const wrong: string[] = [];
  const check = async ([name, [bytes, sha]]: [string, [number, string]]) => {
    const there = found.get(folder + name);
    found.delete(folder + name);
    if (there !== bytes) {
      wrong.push(`${name} ${there === undefined ? "missing" : "has another size"}`);
      return;
    }
    const copy = join(dir, `back-${name.replaceAll("/", "-")}`);
    await store.get(folder + name, copy);
    if ((await weigh(copy))[1] !== sha) wrong.push(`${name} changed`);
    await rm(copy);
  };
  await each(Object.entries(files), check, signal);
  return [
    ...wrong,
    ...[...found.keys()].map((key) => `${key.slice(folder.length)} does not belong`),
  ];
}

export async function confirm(place: Place, files: Files): Promise<void> {
  const wrong = await differences(place, files);
  if (wrong.length > 0) throw new Error(`the stored package differs: ${wrong[0] ?? ""}`);
}
