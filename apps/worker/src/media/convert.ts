// VD-210. One ffmpeg run decodes the master once and writes the asked qualities. The pipeline runs it twice: 360 first, so
// that the creator can look at the episode early, then the others. All runs share one grid of key frames.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { caged, source, toolFolder, words } from "./cage.ts";
import { Refused } from "./jobs.ts";
import type { Video } from "./inspect.ts";
import { FIRST, fit, GROUP, output, type Rung } from "./ladder.ts";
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
  /** The small pictures and the plain sound that a print is made from (VD-711): nothing decodes the file for them again. */
  print?: Record<"pictures" | "sound", { filter: string; file: string }> | undefined;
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
function graphs(video: Video, { rungs, sound, print }: Recipe): string[] {
  const top = rungs.at(-1) ?? fit(video, video.width);
  const taps = rungs.map(({ w }) => `[s${w}]`);
  const parts = rungs.map(({ w, h }) => `[s${w}]scale=${w}:${h}:flags=bicubic[v${w}]`);
  if (hasSheets(rungs)) {
    const { w, h } = fit(video, SHEET.w);
    const small = `select='not(mod(n\\,${GROUP * video.fps}))',scale=${w}:${h},tile=${SHEET.columns}x${SHEET.rows}`;
    parts.push(`[sheet]${small}[tiles]`);
    taps.push("[sheet]");
  }
  if (print) taps.push("[still]");
  if (print) parts.push(`[still]${print.pictures.filter}[stills]`);
  const whole = `[0:${video.video}]${steady(video.fps)},${look(video, top)},split=${taps.length}`;
  const picture = [whole + taps.join(""), ...parts].join(";");
  if (sound === null) return [picture];
  const heard = rungs.map(({ w }) => `[a${w}]`);
  if (print) heard.push(`[plain];[plain]${print.sound.filter}[samples]`);
  return [picture, `[0:${video.audio ?? 0}]${sound},asplit=${heard.length}${heard.join("")}`];
}
/** What a run writes besides its qualities. */
const extras = ({ rungs, sound, print }: Recipe): string[] => [
  ...(hasSheets(rungs) ? words("-map [tiles] -fps_mode vfr sheet-%02d.png") : []),
  ...(print ? words(`-map [stills] -fps_mode vfr -f rawvideo ${print.pictures.file}`) : []),
  ...(print && sound !== null ? words(`-map [samples] -f s16le ${print.sound.file}`) : []),
];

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

export async function convert(file: string, video: Video, recipe: Recipe): Promise<Rendition[]> {
  const { dir, rungs, tag, signal, onProgress } = recipe;
  const { seconds } = video;
  await Promise.all(rungs.map(({ w }) => toolFolder(join(dir, String(w)))));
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
      ...extras(recipe),
    ],
    dir,
    limits: { cpuS: 120 + 60 * seconds, wallS: 300 + 30 * seconds, memoryMb: 6000, fileMb: 64 },
    signal,
    onOutput: (text) => {
      pictures += text.split("\n").length - 1;
      onProgress?.(Math.min(1, pictures / (seconds * video.fps)));
    },
  }).catch(async (error: unknown) => {
    await notFull(dir);
    throw error;
  });
  return written(dir, rungs, seconds);
}
