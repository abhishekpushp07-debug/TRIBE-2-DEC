// VD-208.09. What a viewer hears of a film, measured and not read from its header: a sound on both sides up to the end, on one
// side alone, for a part of the film only, or none.
import { caged, source, words } from "./cage.ts";
import type { Video } from "./inspect.ts";

export interface Heard {
  /** The second where the sound ends for good, long before the pictures do. 0: there is none. null: it goes on to the end. */
  ends: number | null;
  /** The only side that is heard. */
  only: "left" | "right" | null;
}
/** dB. What an encoder leaves of silence lies under -75, the quietest room a person films in above -60. */
const SILENCE = -60;
/** dB between the loudest moments of the two sides. More is a cable that was half plugged in. */
const APART = 30;
/** A silence at the end that is a smaller share of the film is an ending and no fault. */
const ENDING = 0.25;
const TENTHS =
  "aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,asetnsamples=4800," +
  "astats=metadata=1:reset=1:measure_perchannel=RMS_level:measure_overall=none,ametadata=print:file=-";
const TENTH = /pts_time:(\S+)\n\S+=(\S+)\n\S+=(\S+)/gu;

/** What both sides bring at one moment, in dB. */
interface Moment {
  at: number;
  left: number;
  right: number;
}
const level = (text = ""): number => Number(text.replace("inf", "Infinity"));

function heardIn(moments: Moment[], seconds: number): Heard {
  const last = moments.findLast(({ left, right }) => Math.max(left, right) > SILENCE);
  if (!last) return { ends: 0, only: null };
  const loudest = (side: "left" | "right") => Math.max(...moments.map((moment) => moment[side]));
  const gap = loudest("left") - loudest("right");
  const ends = Math.round(last.at * 10 + 1) / 10;
  const side = gap > 0 ? "left" : "right";
  return {
    ends: ends < seconds * (1 - ENDING) ? ends : null,
    only: Math.abs(gap) > APART ? side : null,
  };
}

/** Listens to the whole film as both ears of a viewer do, a tenth of a second at a time. */
export async function listen(
  file: string,
  { demuxer, audio, seconds }: Pick<Video, "demuxer" | "audio" | "seconds">,
  dir: string,
): Promise<Heard> {
  if (audio === null) return { ends: 0, only: null };
  const { stdout } = await caged({
    tool: "ffmpeg",
    args: [
      ...words("-nostdin -v error -t"),
      String(seconds),
      ...source(demuxer, file),
      ...words(`-map 0:${audio} -af ${TENTHS} -f null -`),
    ],
    dir,
    limits: { cpuS: 30 + seconds, wallS: 60 + 2 * seconds, memoryMb: 1500, fileMb: 1 },
  });
  const moments = [...stdout.matchAll(TENTH)].map(([, at, left, right]) => ({
    at: Number(at),
    left: level(left),
    right: level(right),
  }));
  return heardIn(moments, seconds);
}

/** The words of the creator's warnings: a code, and what it is about. */
export function toldOf({ ends, only }: Heard): string[] {
  if (ends === 0) return ["SILENT"];
  const side = only === null ? [] : [`ONE_SIDE ${only}`];
  return ends === null ? side : [...side, `SOUND_ENDS ${ends}`];
}
