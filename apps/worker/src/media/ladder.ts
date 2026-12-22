// VD-210. The qualities, named by their width: every episode is upright, so the width is the short edge. 270 with its
// sound stays under 320 kbit/s in every segment, so that it plays on 400.
import { words } from "./cage.ts";
import type { Video } from "./inspect.ts";
import type { Size } from "./look.ts";

/** Seconds between key frames; a segment holds three of these groups. */
export const GROUP = 2;
const SEGMENT = 6;
/** kbit/s: the most the picture may take over any second or so, and the sound. */
const LADDER = [
  { w: 270, video: 215, audio: 64 },
  { w: 360, video: 450, audio: 64 },
  { w: 540, video: 900, audio: 96 },
  { w: 720, video: 1600, audio: 96 },
  { w: 1080, video: 3000, audio: 96 },
];
export type Rung = Size & { video: number; audio: number };
/** The rates of the sound. Each has one finished file in the job's folder (loudness.ts). */
export const RATES = [...new Set(LADDER.map(({ audio }) => audio))];
export const soundFile = (kbps: number): string => `sound-${kbps}.mp4`;

const even = (n: number): number => 2 * Math.round(n / 2);
/** The quality that is made first: enough for the creator to look at the episode while the others are made. */
export const FIRST = 360;
/** The height for a width, in the shape of the source. */
export const fit = (video: Pick<Video, "width" | "height">, w: number): Size => ({
  w,
  h: even((w * video.height) / video.width),
});

/** What this source is large enough for, and the widths it is not. */
export function ladder(video: Video): { rungs: Rung[]; skipped: number[] } {
  const rungs = LADDER.filter(({ w }) => w <= video.width);
  return {
    rungs: rungs.map((rung) => ({ ...rung, ...fit(video, rung.w) })),
    skipped: LADDER.filter(({ w }) => w > video.width).map(({ w }) => w),
  };
}

/** One HLS output in its own folder, up to its file name: fMP4 segments of 6 s, a closed group of pictures every 2 s and nowhere
 * else, sound and picture in short turns, so that both start after the first bytes. The finished sound files follow the master
 * as inputs, in the order of RATES. */
export function output({ w, video: most, audio }: Rung, video: Video): string[] {
  const group = GROUP * video.fps;
  const sound = `-map ${RATES.indexOf(audio) + 1}:a -c:a copy `;
  return words(
    `-map [v${w}] -c:v libx264 -threads 4 -profile:v high -preset fast -crf 23 -maxrate ${most}k -bufsize ${most}k ` +
      `-g ${group} -keyint_min ${group} -sc_threshold 0 -flags +cgop ${video.audio === null ? "" : sound}` +
      `-map_metadata -1 -map_chapters -1 -f hls -hls_time ${SEGMENT} -hls_playlist_type vod -hls_segment_type fmp4 ` +
      `-hls_flags independent_segments -hls_fmp4_init_filename init.mp4 -hls_segment_options frag_interleave=4 -hls_segment_filename ${w}/%03d.m4s`,
  );
}
