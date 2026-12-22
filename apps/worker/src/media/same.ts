// VD-221. What was judged is what goes out: a key frame every 2 s of every finished quality is compared with the prints the
// judge's own pass left behind. Another picture in one segment of one quality is enough to refuse the package.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { caged, source, words } from "./cage.ts";
import type { Rendition } from "./convert.ts";
import { EDGE } from "./frames.ts";
import type { Video } from "./inspect.ts";
import { GROUP } from "./ladder.ts";
import { TINY } from "./look.ts";

const PRINT = 256;
/** Average and largest difference of the 256 grey cells. Our heaviest compression stays far below both. */
const MOST = { mean: 10, cell: 70 };

interface Work {
  dir: string;
  video: Video;
  renditions: readonly Rendition[];
  /** In hex, of sealed files: they are opened here as a phone opens them. */
  key?: string | undefined;
  signal?: AbortSignal | undefined;
}

function alike(a: Buffer, b: Buffer): boolean {
  let [sum, worst] = [0, 0];
  for (let i = 0; i < PRINT; i++) {
    const gap = Math.abs((a[i] ?? 0) - (b[i] ?? 255));
    sum += gap;
    worst = Math.max(worst, gap);
  }
  return sum / PRINT <= MOST.mean && worst <= MOST.cell;
}

const printAt = (all: Buffer, i: number): Buffer => all.subarray(i * PRINT, (i + 1) * PRINT);

export async function shows({ dir, video, renditions, key, signal }: Work): Promise<boolean> {
  const inputs = renditions.flatMap(({ w }) => [
    ...words("-skip_frame nokey -allowed_extensions ALL"),
    ...(key === undefined ? [] : ["-seg_format_options", `decryption_key=${key}`]),
    ...source("hls", `${w}/index.m3u8`, 1),
  ]);
  const graph = renditions.map(
    ({ w }, i) => `[${i}:v]scale=${EDGE}:${EDGE}:flags=bicubic,${TINY}[p${w}]`,
  );
  const outputs = renditions.flatMap(({ w }) =>
    words(`-map [p${w}] -fps_mode passthrough -f rawvideo made-${w}.gray`),
  );
  await caged({
    tool: "ffmpeg",
    args: [
      ...words("-nostdin -v error -y"),
      ...inputs,
      "-filter_complex",
      graph.join(";"),
      ...outputs,
    ],
    dir,
    limits: {
      cpuS: 60 + 2 * video.seconds,
      wallS: 120 + 4 * video.seconds,
      memoryMb: 3000,
      fileMb: 2,
    },
    signal,
  });
  const judged = await readFile(join(dir, "judged.gray"));
  const groups = Math.floor(video.seconds / GROUP);
  for (const { w } of renditions) {
    const made = await readFile(join(dir, `made-${w}.gray`));
    for (let i = 0; i < groups; i++)
      if (!alike(printAt(judged, i * GROUP), printAt(made, i))) return false;
  }
  return true;
}
