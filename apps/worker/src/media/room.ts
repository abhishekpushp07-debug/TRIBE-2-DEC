// VD-209. Disk is promised before it is used: every job folder says how large it may grow, and a job that would leave less
// than its share of the disk free (a tenth, unless set otherwise) waits in the line instead of failing.
import { readdir, readFile, stat, statfs, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { NoRoom } from "./jobs.ts";

interface Disk {
  free: number;
  total: number;
}
export interface Keep {
  /** This share of the disk stays free, from 0 to 1. */
  keepFree: number;
  disk?: (folder: string) => Promise<Disk>;
}

async function diskOf(folder: string): Promise<Disk> {
  const { bavail, blocks, bsize } = await statfs(folder);
  return { free: bavail * bsize, total: blocks * bsize };
}

/** Bytes a job folder may still grow by. A folder that vanishes meanwhile needs nothing. */
async function stillNeeds(folder: string): Promise<number> {
  try {
    const need = Number(await readFile(join(folder, "need"), "utf8"));
    const files = await readdir(folder, { recursive: true, withFileTypes: true });
    const sizes = files
      .filter((file) => file.isFile())
      .map(async (file) => (await stat(join(file.parentPath, file.name))).size);
    let used = 0;
    for (const size of await Promise.all(sizes)) used += size;
    return Math.max(0, need - used);
  } catch {
    return 0;
  }
}

/** Under this a part of an episode may not fit any more. */
const FULL = 64 * 1024 * 1024;
/** Ends the attempt as a wait when a disk is full. ffmpeg does not always say so: it can leave its files short and end well. */
export async function notFull(dir: string): Promise<void> {
  if ((await diskOf(dir)).free < FULL) throw new NoRoom("the disk is full");
}

/** Promises `bytes` in all to one job folder. Its own promise is written first, so two at once can only both wait. */
export async function reserve(dir: string, bytes: number, keep: Keep): Promise<void> {
  const root = dirname(dir);
  await writeFile(join(dir, "need"), String(bytes));
  const { free, total } = await (keep.disk ?? diskOf)(root);
  const folders = (await readdir(root)).map((name) => stillNeeds(join(root, name)));
  let promised = 0;
  for (const more of await Promise.all(folders)) promised += more;
  if (free - promised < total * keep.keepFree)
    throw new NoRoom("not enough disk for this file now");
}
