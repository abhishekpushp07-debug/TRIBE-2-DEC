// VD-212. Turns the finished qualities into a package: the pictures around them, the main playlist, the public list and
// the record of every file.
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { lengthOf, type Rendition } from "./convert.ts";
import type { Video } from "./inspect.ts";
import { covers, preview } from "./offer.ts";
import { describe, digestOf, type Files } from "./pack.ts";
import { codecsOf, mainPlaylist, type Told } from "./playlist.ts";
import { nameKey, type Lock } from "./seal.ts";

export interface Made {
  dir: string;
  video: Video;
  renditions: Rendition[];
  skipped: number[];
  loudness: number;
  posters: number[];
  /** The key of a sealed package. */
  lock: Lock | null;
  signal?: AbortSignal | undefined;
}
/** Everything a phone may know about the package. No address, owner, score or file name of the upload. */
interface Shown {
  v: 1;
  duration_ms: number;
  /** Of the largest quality. */
  width: number;
  height: number;
  renditions: { w: number; h: number; kbps: number; bytes: number; codecs: string }[];
  /** Widths left out because the upload is smaller. */
  skipped: number[];
  posters: string[];
  strip: string;
  captions: string[];
  /** Only a sealed package has it: the scheme, and the id of the key that a licence must hold. */
  seal?: { scheme: "cbcs"; key: string };
}
type Sound = { silent: true; loudness: null } | { silent: false; loudness: number };
export type Manifest = Shown & Sound;
export interface Package {
  files: Files;
  digest: string;
  manifest: Manifest;
}

/** The files of one quality. */
export const named = ({ w, segments }: Rendition): string[] =>
  ["index.m3u8", "init.mp4", ...segments.map(({ name }) => name)].map((name) => `${w}/${name}`);

async function measured(
  dir: string,
  one: Rendition,
  silent: boolean,
): Promise<Told & { bytes: number }> {
  const sizes = await Promise.all(
    one.segments.map(async ({ name }) => (await stat(join(dir, String(one.w), name))).size),
  );
  const bytes = sizes.reduce((sum, size) => sum + size, 0);
  const rates = sizes.map((size, i) => (size * 8) / Math.max(1, one.segments[i]?.seconds ?? 1));
  const codecs = codecsOf(await readFile(join(dir, String(one.w), "init.mp4")), silent);
  const average = (bytes * 8) / lengthOf(one.segments);
  return { w: one.w, h: one.h, bytes, peak: Math.max(average, ...rates), average, codecs };
}

export async function finish(made: Made): Promise<Package> {
  const { dir, video, renditions, skipped, loudness, lock } = made;
  const sound: Sound =
    video.audio === null ? { silent: true, loudness: null } : { silent: false, loudness };
  const told = await Promise.all(renditions.map((one) => measured(dir, one, sound.silent)));
  await writeFile(join(dir, "master.m3u8"), mainPlaylist(told, video.fps));
  if (lock) await nameKey(dir, renditions, lock);
  const posters = await covers(made);
  const strip = await preview(made);
  const files = await describe(dir, [
    "master.m3u8",
    ...renditions.flatMap(named),
    ...posters,
    ...strip,
  ]);
  const { w: width = 0, h: height = 0 } = renditions.at(-1) ?? {};
  const manifest: Manifest = {
    v: 1,
    duration_ms: Math.round(video.seconds * 1000),
    width,
    height,
    ...sound,
    renditions: told.map(({ w, h, average, bytes, codecs }) => ({
      w,
      h,
      kbps: Math.ceil(average / 1000),
      bytes,
      codecs,
    })),
    skipped,
    posters,
    strip: "strip.vtt",
    captions: [],
    ...(lock && { seal: { scheme: "cbcs", key: lock.id } }),
  };
  return { files, digest: digestOf(files), manifest };
}
