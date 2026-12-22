// VD-215 and VD-223. A creator's own cover: one stranger's picture becomes four clean ones, upright 9:16 from the middle.
// The upload is drawn again, so nothing of the camera, the place or the file itself is left.
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { caged, source, ToolFailed, words } from "./cage.ts";
import { EDGE, showPictures } from "./frames.ts";
import { Refused } from "./jobs.ts";
import { sniff, streams } from "./inspect.ts";
import { jpeg, PICTURE } from "./jpeg.ts";
import { judging, type Judge, type Verdict } from "./judge.ts";

const MOST_BYTES = 20 * 1024 * 1024;
const MOST_EDGE = 12_000;
/** A grid asks for 270 or 360, a home card for 720, a full screen for 1080: each with what it may weigh. */
const WIDTHS = [
  { w: 270, mostBytes: 25_000 },
  { w: 360, mostBytes: 25_000 },
  { w: 720, mostBytes: 60_000 },
  { w: 1080, mostBytes: 120_000 },
];
export const COVER = { w: 1080, h: 1920 };
export interface Size {
  w: number;
  h: number;
}
const MIDDLE = "crop='min(iw,ih*9/16)':'min(ih,iw*16/9)'";

export interface Work {
  dir: string;
  signal?: AbortSignal | undefined;
}

/** Width and height of a picture file. */
async function sizeOf(file: string, dir: string, demuxer: string): Promise<[number, number]> {
  const [facts] = await streams(file, dir, [demuxer]);
  return [Number(facts?.get("width")), Number(facts?.get("height"))];
}

/** Draws the upload again as `upright.png`: turned as the camera held it, without any of its metadata. */
async function redraw(file: string, demuxer: string, { dir, signal }: Work): Promise<void> {
  const how = "-frames:v 1 -map_metadata -1 -pix_fmt rgb24 -c:v png upright.png";
  try {
    await caged({
      tool: "ffmpeg",
      args: [...words("-nostdin -v error -xerror -y"), ...source(demuxer, file), ...words(how)],
      dir,
      limits: { ...PICTURE, fileMb: 500 },
      signal,
    });
  } catch (error) {
    if (error instanceof ToolFailed && error.kind === "exit") throw new Refused("DAMAGED");
    throw error;
  }
}

/** Refuses what cannot be a cover, and lets the judge see the whole picture and the part of it that will be shown. */
export async function checkCover(
  judge: Judge,
  file: string,
  { least, ...work }: Work & { least: number },
): Promise<{ verdict: Verdict; size: Size; upright: Size }> {
  const { dir, signal } = work;
  const demuxer = await sniff(file);
  if (demuxer?.endsWith("_pipe") !== true) throw new Refused("NOT_PICTURE");
  if ((await stat(file)).size > MOST_BYTES) throw new Refused("TOO_LARGE");
  const claimed = await sizeOf(file, dir, demuxer);
  if (Math.max(...claimed) > MOST_EDGE) throw new Refused("TOO_LARGE");
  await redraw(file, demuxer, work);
  const [width, height] = await sizeOf(join(dir, "upright.png"), dir, "png_pipe");
  if (width < least) throw new Refused("TOO_SMALL");
  const bench = judging(judge);
  const square = `scale=${EDGE}:${EDGE}:flags=bicubic,setsar=1`;
  const both = `split[a][b];[a]${square}[whole];[b]${MIDDLE},${square}[part];[whole][part]concat`;
  await caged({
    tool: "ffmpeg",
    args: [
      ...words("-nostdin -v error"),
      ...source("png_pipe", "upright.png"),
      "-filter_complex",
      both,
      ...words("-pix_fmt rgb24 -f rawvideo pipe:1"),
    ],
    dir,
    limits: PICTURE,
    signal,
    read: (bytes) => showPictures(bytes, bench.see),
  });
  const verdict = bench.verdict({ times: [0, 0], complete: true });
  return { verdict, size: COVER, upright: { w: width, h: height } };
}

/** The four pictures, from `upright.png`. */
export async function writeCovers(work: Work): Promise<string[]> {
  const input = source("png_pipe", "upright.png");
  for (const { w, mostBytes } of WIDTHS) {
    const filter = `${MIDDLE},scale=${w}:${(w * 16) / 9}:flags=lanczos,setsar=1`;
    await jpeg({ input, filter, out: `${w}.jpg`, mostBytes }, work);
  }
  return WIDTHS.map(({ w }) => `${w}.jpg`);
}
