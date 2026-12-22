// VD-210 and VD-216. The two text files we write ourselves: the main playlist and the times of the seek preview. All
// addresses in them are relative, so a package plays from any place and any origin.
import { fit } from "./ladder.ts";
import { SHEET } from "./convert.ts";
import type { Video } from "./inspect.ts";

/** What the main playlist says about one quality, all measured. */
export interface Told {
  w: number;
  h: number;
  /** Bits a second: the heaviest segment, and the whole. */
  peak: number;
  average: number;
  codecs: string;
}

/** The codec text of a start file: H.264 profile and level as its own header says them. */
export function codecsOf(init: Buffer, silent: boolean): string {
  const at = init.indexOf("avcC") + 5;
  if (at < 5) throw new Error("the start file names no H.264");
  const video = `avc1.${init.subarray(at, at + 3).toString("hex")}`;
  return silent ? video : `${video},mp4a.40.2`;
}

/** 540 first: players begin with the first entry, and on 4G it is the best guess. */
export function mainPlaylist(list: readonly Told[], fps: number): string {
  const start = list.find(({ w }) => w === 540) ?? list.at(-1);
  const order = [start, ...list.filter((one) => one !== start)].filter((one) => one !== undefined);
  const lines = order.map(
    ({ w, h, peak, average, codecs }) =>
      `#EXT-X-STREAM-INF:BANDWIDTH=${Math.ceil(peak)},AVERAGE-BANDWIDTH=${Math.ceil(average)},` +
      `RESOLUTION=${w}x${h},FRAME-RATE=${fps.toFixed(3)},CODECS="${codecs}"\n${w}/index.m3u8\n`,
  );
  return `#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-INDEPENDENT-SEGMENTS\n${lines.join("")}`;
}

/** A time inside a day, as the text files write it. */
export const clock = (seconds: number): string =>
  new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23);

/** WebVTT with one line per small picture: its time, its sheet and its place on it. */
export function previewTimes(video: Video, every: number): string {
  const { w, h } = fit(video, SHEET.w);
  const each = SHEET.columns * SHEET.rows;
  const cues = Array.from({ length: Math.ceil(video.seconds / every) }, (_, i) => {
    const place = i % each;
    const x = (place % SHEET.columns) * w;
    const y = Math.floor(place / SHEET.columns) * h;
    const sheet = String(Math.floor(i / each) + 1).padStart(2, "0");
    const times = `${clock(i * every)} --> ${clock(Math.min(video.seconds, (i + 1) * every))}`;
    return `${times}\nstrip-${sheet}.jpg#xywh=${x},${y},${w},${h}\n`;
  });
  return `WEBVTT\n\n${cues.join("\n")}`;
}
