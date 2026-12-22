// What the machines say about a video before the rest of its qualities is made: what the judge sees in it, and VD-220.08,
// whether a new video in an episode that viewers know shows the same film, because its views and likes stay with it. Both are
// looked at once a second in their 360 quality; colours, size and a shorter cut do not matter. When less than half of the new
// one is found in the old one, or the two cannot be compared, a person decides with both side by side.
import { join } from "node:path";
import { share } from "../safety/overlap.ts";
import { fingerprint, type Print, PRINT_FILE, PRINT_FILTER } from "../safety/print.ts";
import { caged, source, toolFolder, words } from "./cage.ts";
import { FIRST } from "./ladder.ts";
import { each, type Files } from "./pack.ts";
import { folderOf, type Task, type Told } from "./task.ts";
import { view, type View } from "./view.ts";

const SAME = 0.5;
const LIVE = `select m.id, m.package, m.files from app.episodes e join app.media_assets m on m.id = e.media_id
  where e.id = $1 and e.published_at is not null and m.id <> $2`;
interface Live {
  id: string;
  package: string | null;
  files: Files | null;
}

/** The picture print of the 360 quality that lies in this folder. */
async function printed(dir: string, signal: AbortSignal): Promise<Print> {
  const args = [
    ...words("-nostdin -v error -y -allowed_extensions ALL"),
    ...source("hls", `${FIRST}/index.m3u8`),
    "-vf",
    PRINT_FILTER,
    ...words(`-an -fps_mode passthrough -f rawvideo ${PRINT_FILE}`),
  ];
  const limits = { cpuS: 600, wallS: 900, memoryMb: 2000, fileMb: 16 };
  await caged({ tool: "ffmpeg", args, dir, limits, signal });
  return fingerprint(dir);
}

/** Null: it is the first video, the episode was never out, or the film is the same. */
async function anotherFilm(task: Task): Promise<Told | null> {
  const { dir, signal, job, shop } = task;
  const live = await task.read<Live>(LIVE, [job.asset.episode_id, job.asset.id]);
  if (!live) return null;
  const doubt = { verdict: "review", worst: 1, away: false } as const;
  const names = Object.keys(live.files ?? {}).filter((name) => name.startsWith(`${FIRST}/`));
  if (live.package === null || names.length === 0) return { ...doubt, frames: { beside: live.id } };
  const old = join(dir, "live");
  await toolFolder(old);
  await toolFolder(join(old, String(FIRST)));
  const from = folderOf(job.asset, live.package);
  await each(names, (name) => shop.store.get(from + name, join(old, name), signal), signal);
  const same = share(await printed(dir, signal), (await printed(old, signal)).hashes);
  return same >= SAME ? null : { ...doubt, frames: { beside: live.id, same } };
}

interface Look {
  sha256: string;
  onProgress: (share: number) => void;
}
/** Every machine's word about this file, stored; what counts for it now, where the covers we offer stand and what the creator is told. */
export async function looked(
  task: Task,
  master: Parameters<typeof view>[1],
  { sha256, onProgress }: Look,
): Promise<Omit<View, "verdict"> & { counts: string }> {
  const { dir, signal, shop } = task;
  const { verdict, ...seen } = await view(shop.judge, master, { dir, signal, onProgress });
  const counts = await task.judged(sha256, verdict);
  const other = counts === "block" ? null : await anotherFilm(task);
  if (other) await task.judged(sha256, other, "film");
  return { ...seen, counts };
}
