// How six makers write the head of a film: the same picture and the same turn mark, in six different places and shapes.
import { readFile } from "node:fs/promises";
import { box, edit, u32 } from "./boxes.ts";
import { CARD, stored, type Turn } from "./card.ts";
import { ffmpeg } from "./files.ts";

interface Style {
  how: string;
  /** Also says where the turned picture lies, as Apple does. */
  placed?: true;
  /** Times of 64 bits. */
  long?: true;
}
export const MAKERS: Record<string, Style> = {
  Apple: { how: "-c copy -f mov -video_track_timescale 600 -metadata make=Apple", placed: true },
  Samsung: { how: "-c copy -f mp4 -brand mp42 -video_track_timescale 90000" },
  Google: { how: "-c copy -f mp4 -movflags +faststart -video_track_timescale 90000" },
  Xiaomi: { how: "-c copy -f mp4 -brand mp42", long: true },
  DJI: { how: "-map 0:a -map 0:v -c copy -f mov -timecode 01:00:00:00" },
  "a screen recorder": { how: "-c copy -f mp4 -movflags +frag_keyframe+empty_moov" },
};

const place = (n: number) => Math.max(0, n) * 65_536;
/** Writes a turn into the track header of the picture. */
export function marked(bytes: Buffer, turn: Turn, { placed, long }: Partial<Style> = {}): Buffer {
  const [a, b, c, d] = turn;
  const [w, h] = a === 0 ? [CARD.h, CARD.w] : [CARD.w, CARD.h];
  const [x, y] = placed === true ? [place(-a * w - c * h), place(-b * w - d * h)] : [0, 0];
  const fixed = (n: number) => Math.round(n * 65_536);
  const matrix = u32(fixed(a), fixed(b), 0, fixed(c), fixed(d), 0, x, y, 2 ** 30);
  return edit(bytes, "moov trak tkhd", (head) => {
    const [flags, times, id, length] = [
      head.subarray(9, 12),
      u32(0, 0),
      head.subarray(20, 28),
      head.subarray(28, 32),
    ];
    const [rest, sides] = [head.subarray(32, 48), head.subarray(84)];
    if (long !== true) return box("tkhd", head.subarray(8, 28), length, rest, matrix, sides);
    const start = Buffer.concat([Buffer.from([1]), flags, times, times]);
    return box("tkhd", start, id, u32(0), length, rest, matrix, sides);
  });
}

/** The card as this maker's camera writes it when it is held in this way. */
export async function filmed(dir: string, maker: string, turn: Turn): Promise<Buffer> {
  const style = MAKERS[maker];
  if (!style) throw new Error(`no maker ${maker}`);
  const [card, plain, whole] = [`${dir}/card.pgm`, `${dir}/plain.mp4`, `${dir}/whole.mp4`];
  await stored(card, turn);
  const coded = "-c:v libx264 -preset ultrafast -crf 18 -pix_fmt yuv420p -c:a aac";
  await ffmpeg(`-loop 1 -framerate 24 -i ${card} -f lavfi -i sine -t 1 ${coded} ${plain}`);
  await ffmpeg(`-i ${plain} ${style.how} ${whole}`);
  return marked(await readFile(whole), turn, style);
}
