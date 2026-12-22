// VD-211. The finished sound of an episode: one AAC file for each rate of the ladder, within 1 LU of -14 LUFS and with no
// peak over -1 dB, so that a swipe never shouts and a small speaker never crackles. The whole sound is moved by one gain
// and only its peaks are held back, so a whisper stays quieter than a shout. What counts is measured on the finished file:
// held peaks take loudness away, and AAC adds to a peak.
import { caged, source, words } from "./cage.ts";
import type { Video } from "./inspect.ts";
import { RATES, soundFile } from "./ladder.ts";

const TARGET = -14;
/** How far from its aim a finished sound may be. */
const OFF = 0.3;
/** A quieter sound than -29 LUFS is lifted by 15 dB and no more: the noise of its room comes up with it. */
const MOST = 15 - OFF;
/** The highest gain, with what held peaks and AAC take away again. */
const GAIN = MOST + 3;
/** The highest true peak: -1 dB, and a tenth that the meter may round away. */
const PEAK = -1.1;
/** The first ceiling for the peaks before AAC. */
const CEILING = -2;
const TRIES = 6;
const METER = "ebur128=framelog=quiet:peak=true";

interface Work {
  dir: string;
  signal?: AbortSignal | undefined;
}
type Heard = Pick<Video, "demuxer" | "seconds" | "audio">;
export interface Level {
  /** Where the sound ends up, in LUFS. */
  loudness: number;
  /** The voice may be hard to hear: its creator is told. */
  tooQuiet: boolean;
}
/** Two sides, and as long as the picture in whole AAC frames, so that no silence lies between two episodes. At both ends a
 * fade that is too short to hear takes the click away. */
function shape(seconds: number): string {
  const samples = 1024 * Math.round((seconds * 48_000) / 1024);
  const out = (samples / 48_000 - 0.01).toFixed(4);
  const long = `apad=whole_len=${samples},atrim=end_sample=${samples},afade=d=0.005,afade=t=out:st=${out}:d=0.01`;
  return `aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,${long}`;
}
/** Peaks are held at four times the rate of the sound: between two samples the wave can be higher than both. */
const held = (ceiling: number): string =>
  `aresample=192000,alimiter=limit=${(10 ** (ceiling / 20)).toFixed(4)}:attack=2:release=60:level=0:latency=1,aresample=48000`;

/** What the meter says of a sound; one without any signal is as quiet as the meter goes. */
function told(meter: string): { loudness: number; peak: number } {
  const loudness = Number(/I:\s+(-?[\d.]+) LUFS/u.exec(meter)?.[1] ?? -70);
  return { loudness, peak: Number(/Peak:\s+(-?[\d.]+) dBFS/u.exec(meter)?.[1] ?? -70) };
}

/** Makes the finished sound files, and says what became of the loudness. */
export async function level(file: string, video: Heard, work: Work): Promise<Level> {
  const { seconds } = video;
  const limits = { cpuS: 60 + seconds, wallS: 120 + seconds, memoryMb: 1500, fileMb: 64 };
  const run = async (args: string[], filter: string, out: string) => {
    const all = [
      ...words("-nostdin -hide_banner -nostats -y"),
      ...args,
      "-af",
      filter,
      ...words(out),
    ];
    return (await caged({ ...work, tool: "ffmpeg", args: all, limits })).stderr;
  };
  const from = [
    "-t",
    String(seconds + 1),
    ...source(video.demuxer, file),
    "-map",
    `0:${video.audio ?? 0}`,
  ];
  const first = told(await run(from, `${shape(seconds)},${METER}`, "-f null -")).loudness;
  const aim = Math.min(TARGET, first + MOST);

  /** Packs the sound at one rate and listens to the result, again and again until level and peaks are right. */
  const pack = async (kbps: number, [gain, ceiling]: [number, number], tries = TRIES) => {
    const filter = `${shape(seconds)},volume=${gain.toFixed(2)}dB,${held(ceiling)}`;
    const name = soundFile(kbps);
    await run(from, filter, `-c:a aac -aac_coder fast -b:a ${kbps}k -map_metadata -1 ${name}`);
    const { loudness, peak } = told(await run(source("mov", name, 1), METER, "-f null -"));
    const over = peak - PEAK;
    const next = Math.min(GAIN, gain + aim - loudness);
    if (tries === 1 || (over <= 0 && Math.abs(next - gain) <= OFF)) return loudness;
    return pack(kbps, [next, over > 0 ? ceiling - over - 0.5 : ceiling], tries - 1);
  };
  const levels = await Promise.all(RATES.map((kbps) => pack(kbps, [aim - first, CEILING])));
  const loudness = Math.max(...levels);
  return { loudness: Math.round(loudness), tooQuiet: loudness < TARGET - 1 };
}
