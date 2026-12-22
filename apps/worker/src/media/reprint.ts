// VD-711, VD-715.07. Where the media worker asks the safety lane: is this file known abuse, and is it somebody else's work?
// And the run that prints what went live before the matcher was there, or was printed an older way.
import { appendFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import {
  fingerprint,
  known,
  match,
  PRINT_FILE,
  PRINT_FILTER,
  save,
  SOUND_FILE,
  SOUND_FILTER,
} from "../safety/match.ts";
import { caged, jobFolder, source, words } from "./cage.ts";
import type { Tx } from "./jobs.ts";
import type { Verdict } from "./judge.ts";
import type { Shop } from "./shop.ts";
import type { Task } from "./task.ts";

type Print = Awaited<ReturnType<typeof fingerprint>>;
const LISTED: Verdict = { verdict: "block", worst: 1, frames: [], marked: [], away: false };

/** True for a file on a list: it is sealed as it came, before anything is converted. Only a person's pass on this very file
 * lets it go on. */
export async function listed(task: Task, sha256: string): Promise<boolean> {
  const file = { mediaId: task.job.asset.id, sha256 };
  if (!(await known({ tx: (_, work) => task.fenced(work) }, file))) return false;
  return (await task.judged(sha256, LISTED)) === "block";
}

/** Compares the file with every earlier one before it may become ready. A copy waits for a person from now on. While older
 * files are printed anew, the older kind of print stands second in this list. */
export async function compare(task: Task, sha256: string): Promise<void> {
  const prints = [await fingerprint(task.dir)] as const;
  const file = { mediaId: task.job.asset.id, sha256, prints };
  const { matches, songs, closest } = await match({ tx: (_, work) => task.fenced(work) }, file);
  const found = { matches: matches.length, songs: songs.length, closest };
  task.shop.log("media_compared", { job: task.job.id, ...found });
}

interface Older {
  media_id: string;
  drama_id: string;
  sha256: string;
  package: string;
  silent: boolean;
}
/** Which way of printing is written now. */
export const VERSION = 1;
const NEXT = "select * from app.print_next($1, interval '5 minutes')";
interface Run {
  tx: Tx;
  version: number;
  print: (older: Older) => Promise<Print>;
}
/** Prints the next live file that has no print of this version. False: none is left. */
export async function reprint({ tx, version, print }: Run): Promise<boolean> {
  const older = await tx(async (c) => (await c.query<Older>(NEXT, [version])).rows[0]);
  if (older === undefined) return false;
  const { media_id: mediaId, sha256 } = older;
  await save({ tx: (_, work) => tx(work) }, { mediaId, sha256, print: await print(older) });
  return true;
}

/** The 360 quality as one file: its start, then its parts in their order. */
async function whole(store: Shop["store"], folder: string, dir: string): Promise<string> {
  const names = (await store.list(folder)).map(({ key }) => key.slice(folder.length));
  const parts = names.filter((name) => name.endsWith(".m4s")).sort();
  const file = join(dir, "whole.mp4");
  for (const name of ["init.mp4", ...parts]) {
    await store.get(folder + name, join(dir, "part"));
    await appendFile(file, await readFile(join(dir, "part")));
  }
  return file;
}
/** Makes a print from a finished package, in a folder of this worker's own. */
export const fromPackage =
  ({ store, root }: Pick<Shop, "store" | "root">, me: string) =>
  async (older: Older): Promise<Print> => {
    const dir = join(root, `print-${me}`);
    await rm(dir, { recursive: true, force: true });
    await jobFolder(dir);
    try {
      const file = await whole(store, `p/${older.drama_id}/${older.package}/360/`, dir);
      const first = "setpts=PTS-STARTPTS"; // a package begins a little after zero
      const pictures = words(`-map 0:v -vf ${first},${PRINT_FILTER} -f rawvideo ${PRINT_FILE}`);
      const sound = words(`-map 0:a -af ${SOUND_FILTER} -f s16le ${SOUND_FILE}`);
      const plain = words("-nostdin -v error -nostats -y");
      await caged({
        tool: "ffmpeg",
        args: [...plain, ...source("mov", file), ...pictures, ...(older.silent ? [] : sound)],
        dir,
        limits: { cpuS: 600, wallS: 900, memoryMb: 2000, fileMb: 64 },
      });
      return await fingerprint(dir);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
