// VD-221. The pictures the judge sees, taken from exactly the frames viewers will get and squeezed whole into 384x384: a
// picture at a random place in every half second, every picture that differs strongly from the last change, the last one of
// all, and every small picture of the seek preview. The places are drawn anew for each attempt and told to nobody: a file
// made to be clean at known places must not pass. ffmpeg's own scene score is not enough: it compares with the previous
// change, so pictures that alternate quickly score nothing.
import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { caged, source, ToolFailed, words } from "./cage.ts";
import type { Video } from "./inspect.ts";
import { look, steady, TINY } from "./look.ts";
import { CHANGES } from "./still.ts";

export const EDGE = 384;
const BYTES = EDGE * EDGE * 3;

export interface Taken {
  /** Milliseconds from the start, one per picture shown. */
  times: number[];
  /** False when the video cuts so often, or broke in such a way, that some pictures were left out. */
  complete: boolean;
}
export interface Work {
  dir: string;
  signal?: AbortSignal | undefined;
  /** Gets the RGB bytes of one picture, which are overwritten afterwards. The video waits for it. */
  see: (rgb: Uint8Array) => Promise<void>;
}
type Seen = Pick<Video, "demuxer" | "video" | "seconds" | "fps" | "transfer" | "matrix">;

/** The next place lies between half and all of `half` pictures further on, so no half second is ever skipped, and a scene
 * that short is always seen, however little it differs. */
function places(half: number): string {
  const least = Math.floor(half / 2) + 1;
  const first = `st(0,${randomInt(2 ** 47)});st(1,${randomInt(half)})`;
  const next = `n+${least}+floor(random(0)*${half - least + 1})`;
  return `select='if(eq(n,0),${first});if(eq(n,ld(1)),st(1,${next});1,0)'`;
}

/** Random places, and every picture in which a fifteenth of the 8x8 blocks moved by 60 levels a pixel since the last such
 * change. A camera that moves stays below that, a cut does not. One picture every 8 s comes from there in any case, so that
 * neither side ever waits long for the other. The end is held for half a second more: the last picture is among them. */
function pick(fps: number): string {
  const half = Math.floor(fps / 2);
  const moved = `mpdecimate=hi=${64 * 255}:lo=${64 * 60}:frac=1:max=${8 * fps - 1}`;
  return (
    `tpad=stop=${half}:stop_mode=clone,split[c][d];[c]${places(half)}[e];[d]${moved}[f];` +
    "[e][f]interleave,select='isnan(prev_selected_t)+gt(t,prev_selected_t)'," +
    "metadata=add:key=kept:value=1,metadata=print:file=frames.txt"
  );
}

/** Cuts the raw stream into pictures. */
export async function showPictures(bytes: Readable, see: Work["see"]): Promise<void> {
  const rgb = new Uint8Array(BYTES);
  let have = 0;
  for await (const chunk of bytes) {
    if (!(chunk instanceof Uint8Array)) continue;
    let from = 0;
    while (from < chunk.length) {
      const part = chunk.subarray(from, from + BYTES - have);
      rgb.set(part, have);
      from += part.length;
      have = (have + part.length) % BYTES;
      if (have === 0) await see(rgb);
    }
  }
}

/** Shows the pictures to `see` in order. Also writes `judged.gray`, one tiny print a second of what was judged, and
 * `moved.txt`, the seconds in which the picture changed. */
export async function sampleFrames(file: string, video: Seen, work: Work): Promise<Taken> {
  const { dir, signal, see } = work;
  const { seconds, fps } = video;
  const most = 6 * Math.ceil(seconds) + 12;
  const all = `[0:${video.video}]${steady(fps)},${look(video, { w: EDGE, h: EDGE })},split[a][b]`;
  const once = `[b]select='not(mod(n\\,${fps}))',split[d][e];[d]${TINY}[prints];[e]${CHANGES}`;
  const graph = `${all};[a]${pick(fps)}[kept];${once}`;
  const kept = `-map [kept] -fps_mode passthrough -frames:v ${most} -pix_fmt rgb24 -f rawvideo pipe:1`;
  let broken = false;
  try {
    await caged({
      tool: "ffmpeg",
      args: [
        ...words("-nostdin -v error -y -t"),
        String(seconds),
        ...source(video.demuxer, file),
        "-filter_complex",
        graph,
        ...words(`${kept} -map [prints] -fps_mode passthrough -f rawvideo judged.gray`),
      ],
      dir,
      limits: { cpuS: 60 + 10 * seconds, wallS: 300 + 6 * seconds, memoryMb: 3000, fileMb: 8 },
      signal,
      read: (bytes) => showPictures(bytes, see),
    });
  } catch (error) {
    if (!(error instanceof ToolFailed) || error.kind === "stopped") throw error;
    broken = true; // conversion will meet the same fault; until then the file is in doubt, not lost
  }
  const text = await readFile(join(dir, "frames.txt"), "utf8");
  const end = Math.floor(seconds * 1000);
  const times = [...text.matchAll(/pts_time:([\d.]+)/gu)]
    .map(([, at]) => Math.min(end, Math.round(Number(at) * 1000)))
    .slice(0, most);
  return { times, complete: !broken && times.length < most };
}
