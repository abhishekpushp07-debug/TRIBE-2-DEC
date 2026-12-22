// VD-221. The pictures the judge sees, taken from exactly the frames viewers will get and squeezed whole into 384x384: one a
// second, and every picture that differs strongly from the last one taken. ffmpeg's own scene score is not enough: it
// compares with the previous change, so pictures that alternate quickly score nothing.
import { open, readFile } from "node:fs/promises";
import { join } from "node:path";
import { caged, source } from "./cage.ts";
import type { Video } from "./inspect.ts";
import { look } from "./look.ts";

export const EDGE = 384;
const BYTES = EDGE * EDGE * 3;

export interface Frames {
  /** Milliseconds from the start, one per frame. */
  times: number[];
  /** False when the video cuts so often that some pictures were left out. */
  complete: boolean;
  /** The RGB bytes of one frame. */
  pixels(index: number): Promise<Uint8Array>;
}
interface Work {
  dir: string;
  signal?: AbortSignal | undefined;
}
type Seen = Pick<Video, "demuxer" | "video" | "seconds" | "fps" | "transfer" | "matrix">;

/** Reads one picture of the raw file. */
async function pixels(file: string, index: number): Promise<Uint8Array> {
  const rgb = new Uint8Array(BYTES);
  const f = await open(file);
  try {
    const { bytesRead } = await f.read(rgb, 0, BYTES, index * BYTES);
    if (bytesRead !== BYTES) throw new Error("a frame is missing");
  } finally {
    await f.close();
  }
  return rgb;
}

/** Kept when over half of its 8x8 blocks moved by 40 levels a pixel, or when a second has passed. */
const pick = (fps: number) => `mpdecimate=hi=${64 * 255}:lo=${64 * 40}:frac=0.5:max=${fps - 1}`;

export async function sampleFrames(file: string, video: Seen, work: Work): Promise<Frames> {
  const { dir, signal } = work;
  const { seconds, fps } = video;
  const most = 4 * Math.ceil(seconds) + 10;
  const size = look(video, { w: EDGE, h: EDGE });
  const chain = `setpts=PTS-STARTPTS,fps=${fps},${size},${pick(fps)},metadata=add:key=kept:value=1,metadata=print:file=frames.txt`;
  const input = ["-t", String(seconds), ...source(video.demuxer, file), "-map", `0:${video.video}`];
  const output = ["-frames:v", String(most), "-pix_fmt", "rgb24", "-f", "rawvideo", "frames.rgb"];
  await caged({
    tool: "ffmpeg",
    args: [
      "-nostdin",
      "-v",
      "error",
      "-y",
      ...input,
      "-vf",
      chain,
      "-fps_mode",
      "passthrough",
    ].concat(output),
    dir,
    limits: {
      cpuS: 60 + 10 * seconds,
      wallS: 120 + 10 * seconds,
      memoryMb: 3000,
      fileMb: Math.ceil((most * BYTES) / 1_000_000),
    },
    signal,
  });
  const text = await readFile(join(dir, "frames.txt"), "utf8");
  const times = [...text.matchAll(/pts_time:([\d.]+)/gu)].map(([, at]) =>
    Math.round(Number(at) * 1000),
  );
  return {
    times,
    complete: times.length < most,
    pixels: (index) => pixels(join(dir, "frames.rgb"), index),
  };
}
