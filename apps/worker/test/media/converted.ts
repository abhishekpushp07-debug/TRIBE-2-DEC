// One file through inspection and conversion, as the pipeline does it: 360 first, then the rest.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { jobFolder } from "../../src/media/cage.ts";
import { convert, type Rendition } from "../../src/media/convert.ts";
import { inspect, type Video } from "../../src/media/inspect.ts";
import { FIRST, ladder, type Rung } from "../../src/media/ladder.ts";
import { level } from "../../src/media/loudness.ts";

export interface Made {
  dir: string;
  file: string;
  video: Video;
  /** The progress of the run that makes 360, then of the other. */
  seen: [number[], number[]];
  skipped: number[];
  loudness: number;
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
  const seen: Made["seen"] = [[], []];
  const run = (rungs: Rung[], told: number[]) =>
    convert(file, video, { dir, sound, tag, rungs, onProgress: (share) => told.push(share) });
  const first = rungs.filter(({ w }) => w === FIRST);
  const rest = rungs.filter(({ w }) => w !== FIRST);
  const renditions = await run(first, seen[0]);
  renditions.push(...(await run(rest, seen[1])));
  renditions.sort((a, b) => a.w - b.w);
  return { dir, file, video, seen, skipped, loudness: heard?.loudness ?? 0, renditions };
}

/** One file through a single run that makes the asked sizes together, its sound as it is. */
export async function convertedOnce(
  dir: string,
  make: (file: string) => Promise<unknown>,
  asked: (rungs: Rung[]) => Rung[] = (all) => all,
): Promise<Pick<Made, "dir" | "video" | "renditions">> {
  await jobFolder(dir);
  const file = join(dir, "in.mov");
  await make(file);
  const video = await inspect(file, dir);
  const sound = video.audio === null ? null : "aformat=channel_layouts=stereo";
  const rungs = asked(ladder(video).rungs);
  return { dir, video, renditions: await convert(file, video, { dir, sound, tag: null, rungs }) };
}
