// Clean pictures with the statistics of a real photo: thousands of overlapping shapes, few of them large. A camera that
// moves over such a picture is what an ordinary episode looks like to the scene filter.
import { writeFile } from "node:fs/promises";
import { inspect } from "../../src/media/inspect.ts";
import { qualities } from "../../src/media/qualities.ts";
import { view } from "../../src/media/view.ts";
import { ffmpeg } from "./files.ts";
import { standIn } from "./judged.ts";

const SIDE = 1600;
/** Numbers from 0 to 1 in a fixed order, so that a failure can be repeated. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

export async function leaves(file: string, seed: number): Promise<string> {
  const roll = dice(seed);
  const bell = () => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());
  const pixels = Buffer.alloc(SIDE * SIDE * 3, 105);
  for (let i = 0; i < 6000; i++) {
    const size = Math.min(300, 8 / Math.sqrt(1 - roll()));
    const wide = size * (0.5 + 1.5 * roll());
    const high = size ** 2 / wide;
    const [x, y, grey] = [roll() * SIDE, roll() * SIDE, 110 + 40 * bell()];
    const tone = Math.max(8, Math.min(245, Math.round(grey)));
    for (let row = Math.max(0, Math.ceil(y - high)); row < Math.min(SIDE, y + high); row++) {
      const half = wide * Math.sqrt(Math.max(0, 1 - ((row - y) / high) ** 2));
      const [from, to] = [Math.max(0, Math.ceil(x - half)), Math.min(SIDE, Math.ceil(x + half))];
      if (to > from) pixels.fill(tone, (row * SIDE + from) * 3, (row * SIDE + to) * 3);
    }
  }
  await writeFile(file, Buffer.concat([Buffer.from(`P6\n${SIDE} ${SIDE}\n255\n`), pixels]));
  return file;
}

/** What a hand or a tripod does with a camera, as places of a 540x960 window at the second `t`. */
export const MOVES = {
  "a slow pan": "x=100+40*t:y=300",
  "a walking camera": "x=100+90*t:y=300",
  "a quick pan": "x=100+180*t:y=300",
  "a tilt": "x=300:y=100+100*t",
  "a hand that shakes": "x=300+6*sin(9*t)+4*sin(23*t):y=300+5*sin(11*t)",
};
export async function moving(photo: string, move: string, file: string): Promise<string> {
  await ffmpeg(
    `-loop 1 -framerate 30 -i ${photo} -vf crop=540:960:${move} -t 4 -c:v libx264 -preset ultrafast -pix_fmt yuv420p ${file}`,
  );
  return file;
}

const GREY =
  "-f lavfi -i color=0x808080:size=360x640:rate=30,format=yuv420p,lutyuv=y=128:u=128:v=128";
/** A picture with a pattern, so faint beside plain grey that no block of it moves by 40 levels. */
const FAINT =
  "-f lavfi -i mandelbrot=size=360x640:rate=30,format=yuv420p,lutyuv=y='96+val*64/255':u=128:v=128";
const WHITE = "-f lavfi -i color=white:size=360x640:rate=30";
export interface Faint {
  /** The pattern is shown while this is true, plain grey otherwise. */
  when: string;
  seconds?: number;
  /** The eighth picture is white: it moves the places of anyone who looks at fixed distances from the last change. */
  flash?: boolean;
}
/** A film of plain grey and the faint pattern. The pattern stands in for an unsafe picture. */
export async function faint(file: string, about: Faint): Promise<string> {
  const { when, seconds = 4, flash = false } = about;
  const shown = `[0][1]overlay=enable='${when}'[x];[x][2]overlay=enable='${flash ? "eq(n,7)" : "0"}'`;
  await ffmpeg(
    `${GREY} ${FAINT} ${WHITE} -filter_complex ${shown} -t ${seconds} ` +
      `-c:v libx264 -preset ultrafast -crf 16 -pix_fmt yuv420p ${file}`,
  );
  return file;
}
/** 0.95 for every picture that is not plain. */
export function patterned(rgb: Uint8Array): number {
  let [sum, off] = [0, 0];
  for (let i = 1; i < rgb.length; i += 3) sum += rgb[i] ?? 0;
  const mean = (sum * 3) / rgb.length;
  for (let i = 1; i < rgb.length; i += 3) off += Math.abs((rgb[i] ?? 0) - mean);
  return (off * 3) / rgb.length > 4 ? 0.95 : 0;
}

/** How often a stand-in that refuses every pattern blocks the file `in.mp4` of a folder. Each try is an attempt of its own;
 * the seek pictures are made once, as the pipeline makes them before the judge begins. */
export async function blocked(dir: string, tries: number): Promise<number> {
  const file = `${dir}/in.mp4`;
  const video = await inspect(file, dir);
  const plan = await qualities([file, video], { dir, tag: null });
  await plan.make("first", () => null);
  let count = 0;
  for (let i = 0; i < tries; i++) {
    const { verdict } = await view(standIn(patterned), [file, video], { dir });
    if (verdict.verdict === "block") count++;
  }
  return count;
}
