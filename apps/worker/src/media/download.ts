// The master, read into the job's private folder. Nothing opens it before its size and checksums match the upload.
import { createHash } from "node:crypto";
import { open, statfs } from "node:fs/promises";
import { join } from "node:path";
import { NoRoom, type Asset } from "./jobs.ts";
import type { Store } from "./store.ts";

const PART = 8 * 1024 * 1024; // the upload lane cuts every master into parts of 8 MiB
const SPARE = 1024 ** 3; // room for the finished qualities of ten minutes

export interface Master {
  file: string;
  sha256: string;
}

async function hashes(file: string): Promise<{ whole: string; parts: string[] }> {
  const whole = createHash("sha256");
  const parts: string[] = [];
  const buffer = Buffer.allocUnsafe(PART);
  const source = await open(file);
  try {
    for (;;) {
      const { bytesRead } = await source.read(buffer, 0, PART);
      if (bytesRead === 0) break;
      const part = buffer.subarray(0, bytesRead);
      whole.update(part);
      parts.push(createHash("sha256").update(part).digest("base64"));
    }
  } finally {
    await source.close();
  }
  return { whole: whole.digest("hex"), parts };
}

export async function download(
  store: Store,
  asset: Pick<Asset, "object_key" | "bytes" | "checksums">,
  { dir, signal }: { dir: string; signal?: AbortSignal },
): Promise<Master> {
  const found = await store.head(asset.object_key);
  if (found?.bytes !== asset.bytes) throw new Error("the stored master has another size");
  const disk = await statfs(dir);
  if (disk.bavail * disk.bsize < asset.bytes + SPARE)
    throw new NoRoom("not enough disk for this file");
  const file = join(dir, "master");
  await store.get(asset.object_key, file, signal);
  const { whole, parts } = await hashes(file);
  const wrong = asset.checksums.findIndex((sum, i) => sum !== parts[i]);
  if (wrong !== -1 || parts.length !== asset.checksums.length)
    throw new Error(`part ${wrong + 1} does not match its checksum`);
  return { file, sha256: whole };
}
