// Pictures for phones: JPEG without any metadata, as fine as its byte limit allows.
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { caged, words } from "./cage.ts";

export interface Shot {
  /** Input arguments, ending with the file. */
  input: string[];
  /** ffmpeg filter that ends in the wanted size. */
  filter: string;
  /** File name inside the job's folder. */
  out: string;
  mostBytes: number;
}
interface Work {
  dir: string;
  signal?: AbortSignal | undefined;
}
/** From fine to coarse; the last one is kept whatever its size. */
const QUALITIES = [3, 6, 10, 16, 24, 31];
export const PICTURE = { cpuS: 30, wallS: 60, memoryMb: 2500, fileMb: 64 };

export async function jpeg({ input, filter, out, mostBytes }: Shot, work: Work): Promise<void> {
  const { dir, signal } = work;
  for (const quality of QUALITIES) {
    await caged({
      tool: "ffmpeg",
      args: [
        ...words("-nostdin -v error -y"),
        ...input,
        "-vf",
        `${filter},scale=out_range=full,format=yuvj420p`,
        ...words(`-frames:v 1 -map_metadata -1 -c:v mjpeg -huffman optimal -q:v ${quality}`),
        "-f",
        "mjpeg",
        out,
      ],
      dir,
      limits: PICTURE,
      signal,
    });
    const { size } = await stat(join(dir, out));
    if (size === 0) throw new Error(`no picture came out for ${out}`);
    if (size <= mostBytes) return;
  }
}
