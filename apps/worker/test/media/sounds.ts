// The films of VD-208.09: twelve with one planted fault in their sound, and five that only look as if they had one. Every
// film is eight seconds long.
import { access } from "node:fs/promises";
import { join } from "node:path";
import { ffmpeg } from "./files.ts";

interface Sound {
  /** What the inspection must find. */
  ends: number | null;
  only: "left" | "right" | null;
  /** One expression for each channel, and how it is stored; none leaves the film without a sound track. */
  heard: string | null;
  as?: string;
  seconds?: number;
}
const TONE = "0.2*sin(1884*t)";
const HISS = "0.0004*(random(0)-0.5)";
const until = (end: number, rest = "0"): string => {
  const side = `${TONE}*lt(t,${end})+${rest}`;
  return `${side}|${side}`;
};
const OPUS = "-c:a libopus out.mkv";
export const SOUNDS: Record<string, Sound> = {
  "left alone": { only: "left", ends: null, heard: `${TONE}|0` },
  "right alone, the left hisses": { only: "right", ends: null, heard: `${HISS}|${TONE}` },
  "left alone, with pauses": {
    only: "left",
    ends: null,
    heard: `${TONE}*gt(sin(4*t),0)|0`,
    as: OPUS,
  },
  "right alone, faintly heard on the left": {
    only: "right",
    ends: null,
    heard: `0.0006*sin(1884*t)|${TONE}`,
    as: "-c:a pcm_s16le out.mov",
  },
  "a track that stops at half": { only: null, ends: 4, heard: until(9), seconds: 4 },
  "nothing after 4.3 s": { only: null, ends: 4.3, heard: until(4.3) },
  "a hiss after 3.6 s": { only: null, ends: 3.6, heard: until(3.6, HISS), as: OPUS },
  "one channel, nothing after 4.9 s": {
    only: null,
    ends: 4.9,
    heard: `${TONE}*lt(t,4.9)`,
    as: "-c:a libmp3lame out.mkv",
  },
  "no track": { only: null, ends: 0, heard: null },
  "a track of nothing": { only: null, ends: 0, heard: "0|0" },
  "a hiss": { only: null, ends: 0, heard: `${HISS}|${HISS}` },
  "six channels of nothing": { only: null, ends: 0, heard: "0|0|0|0|0|0:c=5.1" },
  "quiet but whole": { only: null, ends: null, heard: "0.004*sin(1884*t)|0.004*sin(1884*t)" },
  "with pauses and a quiet end": {
    only: null,
    ends: null,
    heard: `${TONE}*gt(sin(4*t),0)*lt(t,6.8)`,
  },
  "one channel": { only: null, ends: null, heard: TONE },
  "a voice in the middle of six": { only: null, ends: null, heard: `0|0|${TONE}|0|0|0:c=5.1` },
  "louder on the left": { only: null, ends: null, heard: `${TONE}|0.1*${TONE}` },
};

/** The sound as an input of ffmpeg. */
function trackOf(heard: string, seconds: number): string {
  const [sides = "", layout = ""] = heard.split(/(?=:c=)/u);
  return `-f lavfi -i aevalsrc='${sides}':d=${seconds}${layout} `;
}
/** The picture of all films, drawn once for a folder. */
async function picture(dir: string): Promise<string> {
  const file = join(dir, "sound-picture.mp4");
  const [drawn] = await Promise.allSettled([access(file)]);
  const card = "-f lavfi -i testsrc2=size=360x640:rate=15:duration=8";
  if (drawn.status === "rejected") await ffmpeg(`${card} -c:v libx264 -preset ultrafast ${file}`);
  return file;
}
/** Makes one of these films in a folder and names the file. */
export async function filmOf(dir: string, sound: Sound): Promise<string> {
  const { heard, as = "-c:a aac out.mp4", seconds = 8 } = sound;
  const track = heard === null ? "" : trackOf(heard, seconds);
  const [coded = "", kind = ""] = as.split(" out.");
  const file = join(dir, `sound.${kind}`);
  await ffmpeg(`-i ${await picture(dir)} ${track}-c:v copy ${coded} ${file}`);
  return file;
}
