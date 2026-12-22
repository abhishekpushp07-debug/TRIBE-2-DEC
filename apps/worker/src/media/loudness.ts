// VD-211. Every episode at -14 LUFS, so that a swipe never shouts. The whole sound is moved by one gain and only its peaks
// are held back, so a whisper stays quieter than a shout. A second look corrects what the held peaks took away.
import { caged, source, words } from "./cage.ts";
import type { Video } from "./inspect.ts";

export const TARGET = -14;
/** Below this there is no speech or music, only the noise of the room: it is left alone. */
const HUSH = -50;
const STEREO = "aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo";
/** Leaves room under -1 dB for what AAC adds to a peak. */
const PEAKS = "alimiter=limit=0.79:attack=2:release=60:level=0:latency=1";

interface Work {
  dir: string;
  signal?: AbortSignal | undefined;
}
type Heard = Pick<Video, "demuxer" | "seconds" | "audio">;
export interface Level {
  filter: string;
  /** Null when the level was left alone. */
  loudness: number | null;
}

/** Integrated loudness of the sound after a filter, in LUFS. */
async function measured(file: string, video: Heard, work: Work & { filter: string }) {
  const { dir, signal, filter } = work;
  const input = ["-t", String(video.seconds), ...source(video.demuxer, file)];
  const meter = `-map 0:${video.audio ?? 0} -af ${filter},ebur128=framelog=quiet -f null -`;
  const { stderr } = await caged({
    tool: "ffmpeg",
    args: [...words("-nostdin -hide_banner -nostats"), ...input, ...words(meter)],
    dir,
    limits: { cpuS: 60 + video.seconds, wallS: 120 + video.seconds, memoryMb: 1500, fileMb: 1 },
    signal,
  });
  return Number(/I:\s+(-?[\d.]+) LUFS/u.exec(stderr)?.[1] ?? -Infinity);
}

/** The sound filter for the conversion, and the level it leads to. */
export async function level(file: string, video: Heard, work: Work): Promise<Level> {
  const first = await measured(file, video, { ...work, filter: STEREO });
  if (first < HUSH) return { filter: STEREO, loudness: null };
  const raised = (gain: number) => `${STEREO},volume=${gain.toFixed(2)}dB,${PEAKS}`;
  const gain = TARGET - first;
  const second = await measured(file, video, { ...work, filter: raised(gain) });
  return { filter: raised(gain + Math.min(6, TARGET - second)), loudness: TARGET };
}
