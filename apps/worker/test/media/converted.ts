// One file through inspection and conversion, as the pipeline does it: 360 first, then the rest.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { convert, type Rendition } from "../../src/media/convert.ts";
import { inspect, type Video } from "../../src/media/inspect.ts";
import { FIRST, ladder } from "../../src/media/ladder.ts";
import { level } from "../../src/media/loudness.ts";

export interface Made {
  dir: string;
  file: string;
  video: Video;
  /** The progress of both runs. */
  seen: number[];
  skipped: number[];
  loudness: number | null;
  renditions: Rendition[];
}

export async function converted(
  dir: string,
  tag: string | null,
  make: (file: string) => Promise<unknown>,
): Promise<Made> {
  await mkdir(dir);
  const file = join(dir, "in.mov");
  await make(file);
  const video = await inspect(file, dir);
  const { rungs, skipped } = ladder(video);
  const heard = video.audio === null ? null : await level(file, video, { dir });
  const sound = heard?.filter ?? null;
  const seen: number[] = [];
  const common = { dir, sound, tag, onProgress: (share: number) => seen.push(share) };
  const first = rungs.filter(({ w }) => w === FIRST);
  const rest = rungs.filter(({ w }) => w !== FIRST);
  const renditions = await convert(file, video, { ...common, rungs: first });
  renditions.push(...(await convert(file, video, { ...common, rungs: rest })));
  renditions.sort((a, b) => a.w - b.w);
  return { dir, file, video, seen, skipped, loudness: heard?.loudness ?? null, renditions };
}
