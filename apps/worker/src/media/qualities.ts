// The qualities of one video in the order they are made: 360 alone, then all others.
import { convert, type Recipe, type Rendition } from "./convert.ts";
import type { Video } from "./inspect.ts";
import { FIRST, ladder } from "./ladder.ts";
import { level } from "./loudness.ts";
import { type Lock, seal } from "./seal.ts";

export interface Qualities {
  skipped: number[];
  loudness: number;
  /** What the creator should know although the file goes on. */
  notes: string[];
  make: (which: "first" | "rest", onProgress: (share: number) => void) => Promise<Rendition[]>;
  seal: (all: readonly Rendition[], secret: Parameters<typeof seal>[2]) => Promise<Lock>;
}
const SILENT = { filter: null, loudness: 0, tooQuiet: false };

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
        rungs: rungs.filter(({ w }) => (w === FIRST) === (which === "first")),
      }),
    seal: (all, secret) => seal(work.dir, all, secret),
  };
}
