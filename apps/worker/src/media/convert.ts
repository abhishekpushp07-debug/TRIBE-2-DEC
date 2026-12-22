// VD-210. One ffmpeg run decodes the master once and writes the asked qualities. The pipeline runs it twice: 360 first, so
// that the creator can look at the episode early, then the others. All runs share one grid of key frames.
import { readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { caged, source, toolFolder, words } from "./cage.ts";
import { Refused } from "./jobs.ts";
import type { Video } from "./inspect.ts";
import { ceiling, FIRST, fit, GROUP, output, type Rung, type Weight } from "./ladder.ts";
import { look, steady } from "./look.ts";
import { notFull } from "./room.ts";

export interface Segment {
  name: string;
  seconds: number;
}
export type Rendition = Rung & { segments: Segment[] };
export interface Recipe {
  dir: string;
  rungs: Rung[];
  /** The sound filter of loudness.ts. */
  sound: string | null;
  /** Written into the start file of every quality when the drama is made with AI. */
  tag: string | null;
  signal?: AbortSignal | undefined;
  onProgress?: ((share: number) => void) | undefined;
}
/** The seek preview: one picture for every 2 s, 120 wide, 45 to a sheet. The run that makes 360 writes the raw sheets. */
export const SHEET = { columns: 9, rows: 5, w: 120 };

const hasSheets = (rungs: Rung[]): boolean => rungs.some(({ w }) => w === FIRST);

/** One line for every picture of the first quality. ffmpeg's own progress is silent until every output has begun, and the
 * sheets begin at the very end. */
const COUNTED = words("-stats_enc_post:v:0 pipe:1 -stats_enc_post_fmt:v:0 {n}");

/** Decode once, scale to the largest quality, and every smaller one from there. The sound has a graph of its own: ffmpeg
 * begins a graph anew when a stream changes its format, and the seek preview would lose the pictures it holds. */
function graphs(video: Video, { rungs, sound }: Recipe): string[] {
  const sheets = hasSheets(rungs);
  const top = rungs.at(-1) ?? fit(video, video.width);
  const taps = rungs.map(({ w }) => `[s${w}]`).join("");
  const parts = [
    `[0:${video.video}]${steady(video.fps)},${look(video, top, "lanczos")},split=${rungs.length + Number(sheets)}${taps}${sheets ? "[sheet]" : ""}`,
    ...rungs.map(({ w, h }) => `[s${w}]scale=${w}:${h}:flags=lanczos[v${w}]`),
  ];
  const { w, h } = fit(video, SHEET.w);
  const small = `select='not(mod(n\\,${GROUP * video.fps}))',scale=${w}:${h},tile=${SHEET.columns}x${SHEET.rows}`;
  if (sheets) parts.push(`[sheet]${small}[tiles]`);
  const heard = rungs.map((rung) => `[a${rung.w}]`).join("");
  const picture = parts.join(";");
  if (sound === null) return [picture];
  return [picture, `[0:${video.audio ?? 0}]${sound},asplit=${rungs.length}${heard}`];
}

/** The segments a finished playlist names. */
export async function segments(playlist: string): Promise<Segment[]> {
  const text = await readFile(playlist, "utf8");
  const lines = [...text.matchAll(/^#EXTINF:([\d.]+),\n(\d+\.m4s)$/gmu)];
  return lines.map(([, seconds, name]) => ({ name: name ?? "", seconds: Number(seconds) }));
}

export const lengthOf = (parts: readonly Segment[]): number => {
  let sum = 0;
  for (const { seconds } of parts) sum += seconds;
  return sum;
};

/** Reads back what was written. A header may promise what the decoder never delivers: such a file is damaged. Once 360 came
 * out whole, a short result is no longer the fault of the file. */
async function written(dir: string, rungs: Rung[], seconds: number): Promise<Rendition[]> {
  const parts = await Promise.all(
    rungs.map(({ w }) => segments(join(dir, String(w), "index.m3u8"))),
  );
  if (parts.some((list) => lengthOf(list) < seconds * 0.97 - 0.5)) {
    await notFull(dir);
    throw hasSheets(rungs) ? new Refused("DAMAGED") : new Error("360 was whole, this run is short");
  }
  return rungs.map((rung, i) => ({ ...rung, segments: parts[i] ?? [] }));
}

/** What the segments of a quality really weigh. */
export async function weigh(dir: string, { w, segments }: Rendition): Promise<Weight> {
  const files = await Promise.all(segments.map(({ name }) => stat(join(dir, String(w), name))));
  const parts = segments.map(({ seconds }, i) => ({ seconds, bytes: files[i]?.size ?? 0 }));
  let bytes = 0;
  for (const part of parts) bytes += part.bytes;
  const average = (bytes * 8) / lengthOf(segments);
  const rates = parts.map((part) => (part.bytes * 8) / Math.max(1, part.seconds));
  return { parts, bytes, average, peak: Math.max(average, ...rates) };
}

/** Converts, weighs what came out, and makes a quality again under a lower ceiling while one of its segments is too heavy. */
export async function convert(file: string, video: Video, recipe: Recipe): Promise<Rendition[]> {
  let made = await once(file, video, recipe);
  for (let tries = 0; tries < 3; tries += 1) {
    const again: Rung[] = [];
    for (const one of made) {
      const lower = ceiling(one, await weigh(recipe.dir, one));
      if (lower !== null) again.push({ ...one, video: lower });
    }
    if (again.length === 0) break;
    const anew = await once(file, video, { ...recipe, rungs: again, onProgress: undefined });
    made = made.map((one) => anew.find(({ w }) => w === one.w) ?? one);
  }
  return made;
}

async function once(file: string, video: Video, recipe: Recipe): Promise<Rendition[]> {
  const { dir, rungs, tag, signal, onProgress } = recipe;
  const { seconds } = video;
  for (const { w } of rungs) {
    await rm(join(dir, String(w)), { recursive: true, force: true });
    await toolFolder(join(dir, String(w)));
  }
  const label = tag === null ? [] : ["-metadata", `comment=${tag}`];
  let pictures = 0;
  await caged({
    tool: "ffmpeg",
    args: [
      ...words("-nostdin -v error -nostats -y -t"),
      String(seconds),
      ...source(video.demuxer, file),
      ...graphs(video, recipe).flatMap((graph) => ["-filter_complex", graph]),
      ...rungs.flatMap((rung, i) => [
        ...output(rung, video),
        ...label,
        ...(i === 0 ? COUNTED : []),
        `${rung.w}/index.m3u8`,
      ]),
      ...(hasSheets(rungs) ? words("-map [tiles] -fps_mode vfr sheet-%02d.png") : []),
    ],
    dir,
    limits: { cpuS: 120 + 60 * seconds, wallS: 300 + 30 * seconds, memoryMb: 6000, fileMb: 64 },
    signal,
    onOutput: (text) => {
      pictures += text.split("\n").length - 1;
      onProgress?.(Math.min(1, pictures / (seconds * video.fps)));
    },
  });
  return written(dir, rungs, seconds);
}
