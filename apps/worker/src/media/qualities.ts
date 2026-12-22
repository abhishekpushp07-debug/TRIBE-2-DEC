// The qualities of one video in the order they are made: 360 alone, then all others.
import { PRINT_FILE, PRINT_FILTER, SOUND_FILE, SOUND_FILTER } from "../safety/match.ts";
import { convert, type Recipe, type Rendition } from "./convert.ts";
import type { Video } from "./inspect.ts";
import { FIRST, ladder } from "./ladder.ts";
import { level } from "./loudness.ts";

export interface Qualities {
  skipped: number[];
  loudness: number;
  /** What the creator should know although the file goes on. */
  notes: string[];
  make: (which: "first" | "rest", onProgress: (share: number) => void) => Promise<Rendition[]>;
}
const SILENT = { filter: null, loudness: 0, tooQuiet: false };
const PRINT = {
  pictures: { filter: PRINT_FILTER, file: PRINT_FILE },
  sound: { filter: SOUND_FILTER, file: SOUND_FILE },
};

/** Measures the sound and says what can be made. Nothing is converted before `make` is called. */
export async function qualities(
  [file, video]: [string, Video],
  work: Pick<Recipe, "dir" | "signal" | "tag">,
): Promise<Qualities> {
  const { rungs, skipped } = ladder(video);
  const sound = video.audio === null ? SILENT : await level(file, video, work);
  return {
    skipped,
    loudness: sound.loudness,
    notes: sound.tooQuiet ? ["TOO_QUIET"] : [],
    make: (which, onProgress) =>
      convert(file, video, {
        ...work,
        sound: sound.filter,
        onProgress,
        print: which === "first" ? PRINT : undefined,
        rungs: rungs.filter(({ w }) => (w === FIRST) === (which === "first")),
      }),
  };
}
