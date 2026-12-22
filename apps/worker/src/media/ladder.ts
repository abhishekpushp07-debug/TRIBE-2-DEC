// VD-210. The qualities, named by their width: every episode is upright, so the width is the short edge. 270 with its
// sound stays under 320 kbit/s in every segment, so that it plays on 400.
import { words } from "./cage.ts";
import type { Video } from "./inspect.ts";
import type { Size } from "./look.ts";

/** Seconds between key frames; a segment holds three of these groups. */
export const GROUP = 2;
const SEGMENT = 6;
/** kbit/s: the most the picture may take over any second or so, and the sound. A minute of 360 stays under 3.7 MB with it. */
const LADDER = [
  { w: 270, video: 215, audio: 64 },
  { w: 360, video: 410, audio: 64 },
  { w: 540, video: 900, audio: 96 },
  { w: 720, video: 1600, audio: 96 },
  { w: 1080, video: 3000, audio: 96 },
];
export type Rung = Size & { video: number; audio: number };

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
  const heard = (audio: number): number => (video.audio === null ? 0 : audio);
  return {
    rungs: rungs.map((rung) => ({ ...rung, ...fit(video, rung.w), audio: heard(rung.audio) })),
    skipped: LADDER.filter(({ w }) => w > video.width).map(({ w }) => w),
  };
}

/** What a finished quality weighs: its segments, all bytes, and bits a second of the whole and of the heaviest segment. */
export interface Weight {
  parts: { seconds: number; bytes: number }[];
  bytes: number;
  average: number;
  peak: number;
}
/** Bits a second. 270 plays on a line of 400 kbit/s, and a phone that chooses by the heaviest segment must not be told a rate
 * far above what the rest of the episode takes. */
const HEAVIEST = { small: 320_000, times: 1.5 };

/** Cuts every segment down to a level and says to which level the average that is left allows them to go. */
function cut(parts: Weight["parts"], level: number): number {
  let [bits, seconds] = [0, 0];
  for (const part of parts) {
    bits += Math.min(part.bytes * 8, level * part.seconds);
    seconds += part.seconds;
  }
  return Math.min(level, (0.97 * HEAVIEST.times * bits) / seconds);
}

/** The ceiling, in kbit/s, under which a quality is made again; null when every segment is light enough. No scene gets less
 * than half of what the ladder allows: where one loud scene stands in near silence, a clean picture counts more. */
export function ceiling(
  { w, video, audio }: Rung,
  { parts, average, peak }: Weight,
): number | null {
  const least = (LADDER.find((rung) => rung.w === w)?.video ?? 0) / 2;
  const small = w === 270 ? HEAVIEST.small : Infinity;
  const light = peak <= small && peak <= HEAVIEST.times * average;
  if (light || video <= least) return null;
  let level = Math.min(small, peak);
  // A lower level makes the average lower too, so the two are brought together in steps.
  for (let step = 0; step < 50; step += 1) level = cut(parts, level);
  const picture = peak / 1000 - audio;
  const lower = (Math.min(video, picture) * (level / 1000 - audio)) / picture;
  return Math.floor(Math.max(least, lower));
}

/** One HLS output in its own folder, up to its file name: fMP4 segments of 6 s, a closed group of pictures every 2 s and nowhere
 * else, sound and picture in short turns, so that both start after the first bytes. */
export function output({ w, video: most, audio }: Rung, video: Video): string[] {
  const group = GROUP * video.fps;
  const sound = `-map [a${w}] -c:a aac -b:a ${audio}k -ar 48000 `;
  const care = w <= FIRST ? "slow" : "fast"; // the small sizes have few bits: 2.5 points more of VMAF for little time
  return words(
    `-map [v${w}] -c:v libx264 -threads 4 -profile:v high -preset ${care} -crf 23 -maxrate ${most}k -bufsize ${most}k ` +
      `-g ${group} -keyint_min ${group} -sc_threshold 0 -flags +cgop ${video.audio === null ? "" : sound}` +
      `-map_metadata -1 -map_chapters -1 -f hls -hls_time ${SEGMENT} -hls_playlist_type vod -hls_segment_type fmp4 ` +
      `-hls_flags independent_segments -hls_fmp4_init_filename init.mp4 -hls_segment_options frag_interleave=4 -hls_segment_filename ${w}/%03d.m4s`,
  );
}
