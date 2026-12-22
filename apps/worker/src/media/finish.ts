// VD-212. Turns the finished qualities into a package: the pictures around them, the main playlist, the public list and
// the record of every file.
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { lengthOf, type Rendition } from "./convert.ts";
import type { Video } from "./inspect.ts";
import { covers, preview } from "./offer.ts";
import { confirm, describe, digestOf, send, type Files, type Place } from "./pack.ts";
import { codecsOf, mainPlaylist, type Told } from "./playlist.ts";
import { shows } from "./same.ts";

export interface Made {
  dir: string;
  video: Video;
  renditions: Rendition[];
  skipped: number[];
  loudness: number;
  posters: number[];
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
}
type Sound = { silent: true; loudness: null } | { silent: false; loudness: number };
export type Manifest = Shown & Sound;
export interface Package {
  files: Files;
  digest: string;
  manifest: Manifest;
}

/** The files of one quality. */
const named = ({ w, segments }: Rendition): string[] =>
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
  const { dir, video, renditions, skipped, loudness } = made;
  const sound: Sound =
    video.audio === null ? { silent: true, loudness: null } : { silent: false, loudness };
  const told = await Promise.all(renditions.map((one) => measured(dir, one, sound.silent)));
  await writeFile(join(dir, "master.m3u8"), mainPlaylist(told, video.fps));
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
  };
  return { files, digest: digestOf(files), manifest };
}

/** Sends the first quality alone, so that its creator can look at it early. Answers what was sent. */
export async function early(place: Place, first: Rendition[]): Promise<Files> {
  const sent = await describe(place.dir, first.flatMap(named));
  await send(place, sent);
  return sent;
}
type Report = (step: "pack" | "verify", percent: number) => void;
/** Checks, packs, uploads and reads back. `sent` is already in the store. */
export async function packed(
  report: Report,
  made: Made,
  [place, sent]: [Place, Files],
): Promise<Package> {
  if (!(await shows(made))) throw new Error("a quality does not show what was judged");
  report("pack", 86);
  const { files, digest, manifest } = await finish(made);
  await send(place, Object.fromEntries(Object.entries(files).filter(([name]) => !(name in sent))));
  report("verify", 95);
  await confirm(place, files);
  return { files, digest, manifest };
}
