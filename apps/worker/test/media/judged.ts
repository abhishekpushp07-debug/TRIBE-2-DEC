// A converted file after one look by a stand-in judge.
import type { Judge } from "../../src/media/judge.ts";
import { view, type View } from "../../src/media/view.ts";
import { converted, type Made } from "./converted.ts";
import { ffmpeg } from "./files.ts";

export { converted } from "./converted.ts";
export { clip, ffmpeg, run, save, scratch } from "./files.ts";

/** Marks pictures by what they show; by default everything is clean. */
export const standIn = (score: (rgb: Uint8Array) => number = () => 0): Judge => ({
  name: "stand-in",
  score: (rgb) => Promise.resolve(score(rgb)),
});
export async function judged(
  made: Made,
  score?: (rgb: Uint8Array) => number,
): Promise<Made & View> {
  const seen = await view(standIn(score), [made.file, made.video], { dir: made.dir });
  return { ...made, ...seen };
}

/** Eleven seconds in three scenes: a test card with moving parts, a slow zoom, still colour bars. */
export const threeScenes = (dir: string): Promise<Made> =>
  converted(dir, null, (file) =>
    ffmpeg(
      "-f lavfi -i testsrc2=size=540x960:rate=30:duration=4 -f lavfi -i mandelbrot=size=540x960:rate=30 " +
        "-f lavfi -i smptebars=size=540x960:rate=30:duration=4 -f lavfi -i sine=duration=11 " +
        "-filter_complex [1]trim=duration=3,setpts=PTS-STARTPTS[m];[0][m][2]concat=n=3 " +
        `-t 11 -c:v libx264 -preset ultrafast -c:a aac ${file}`,
    ),
  );
