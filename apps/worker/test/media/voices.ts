// Sounds as creators upload them: machine voices, voices over music, whispers and shouts, music, streets, drums, a tone.
// Each file is set to a level, and a voice can have bangs in it that are as loud as a file can be.
import { dirname, join } from "node:path";
import { run } from "./files.ts";

const VOICES = {
  awb: "Where were you last night? I waited for you until the rain stopped. Do not lie to me again.",
  kal: "Listen to me. The letter was never in this house. Your brother took it on the morning of the wedding.",
  rms: "Please. Do not open that door. He is standing right behind it, and he knows your name.",
  slt: "I never loved him. I stayed for my mother, for this house, for you. Tomorrow I will leave this town.",
};
/** A chord that is struck twice a second, a little different on each side. */
const chord = (turn: number) =>
  `(0.3*sin(440*PI*t+${turn})+0.2*sin(554*PI*t)+0.2*sin(660*PI*t+${turn})+0.1*sin(1760*PI*t))*(0.35+0.65*exp(-3*mod(t\\,0.5)))`;
const MUSIC = `aevalsrc='${chord(0)}|${chord(1)}':s=48000`;
const NOISE = "anoisesrc=r=48000:seed=7:amplitude=0.9:color=";
const VOLUME = (rule: string) => `volume='${rule}':eval=frame`;
/** A deep drum on every beat and a sharp one between them. */
const DRUMS =
  "aevalsrc='0.8*sin(110*PI*mod(t\\,0.5)+4*exp(-30*mod(t\\,0.5)))*exp(-7*mod(t\\,0.5))" +
  "+0.4*(random(0)*2-1)*exp(-25*mod(t+0.25\\,0.5))':s=48000";
/** Broken at the top, as a phone records a slammed door. */
const BANGS = `${NOISE}white,${VOLUME("2*exp(-mod(t+1.3\\,2.6)*160)")}`;

/** What is heard, as a graph over the voice `[0]` and a source `[1]`. */
const KINDS = {
  awb: ["awb", "anullsrc", "[0]"],
  kal: ["kal", "anullsrc", "[0]"],
  rms: ["rms", "anullsrc", "[0]"],
  slt: ["slt", "anullsrc", "[0]"],
  "over music": ["slt", MUSIC, "[1]volume=-12dB[m];[0][m]amix=2:normalize=0"],
  "whisper and shout": ["rms", "anullsrc", `[0]${VOLUME("if(lt(mod(t\\,5)\\,2.5)\\,0.12\\,1)")}`],
  music: ["awb", MUSIC, "[1]"],
  street: ["awb", `${NOISE}pink,tremolo=f=0.3:d=0.6`, "[1]"],
  drums: ["awb", DRUMS, "[1]"],
  tone: ["awb", "sine=frequency=440:sample_rate=44100", "[1]"],
} satisfies Record<string, [keyof typeof VOICES, string, string]>;
export type Kind = keyof typeof KINDS;
const isKind = (name: string): name is Kind => name in KINDS;
export const kinds = Object.keys(KINDS).filter(isKind);

export interface Heard {
  loudness: number;
  /** True peak in dB. */
  peak: number;
  range: number;
}
/** What ffmpeg's own meter says of a finished file or playlist. */
export async function heard(file: string): Promise<Heard> {
  const args = "-map 0:a -af ebur128=framelog=quiet:peak=true -f null -".split(" ");
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, ...args]);
  const told = stderr.slice(stderr.lastIndexOf("Summary"));
  const read = (name: string) =>
    Number(new RegExp(`${name}:\\s+(\\S+)`, "u").exec(told)?.[1]?.replace("inf", "Infinity"));
  return { loudness: read("I"), peak: read("Peak"), range: read("LRA") };
}

const make = (args: string[]) => run("ffmpeg", ["-v", "error", "-y", ...args]);
const AAC = "-c:a aac -b:a 256k".split(" ");

/** Each kind of each length is made once and measured, then set to many levels. */
const raws = new Map<string, Promise<{ raw: string; loudness: number }>>();
async function rawSound(raw: string, kind: Kind, seconds: number) {
  const [voice, source, graph] = KINDS[kind];
  const said = `flite=voice=${voice}:text='${VOICES[voice]}',aresample=48000,aloop=-1:size=${Math.round(seconds * 48000)}`;
  const inputs = [said, source].flatMap((input) => ["-f", "lavfi", "-i", input]);
  const whole = `${graph}${graph.endsWith("]") ? "anull" : ""},aformat=channel_layouts=stereo`;
  await make([...inputs, "-filter_complex", whole, "-t", String(seconds), raw]);
  return { raw, loudness: (await heard(raw)).loudness };
}

/** One file of a kind at a level in LUFS. Where a file would run over, its peaks are cut, as loud uploads have it. */
export async function sound(
  file: string,
  [kind, level]: [Kind, number],
  { seconds = 6, bangs = false } = {},
): Promise<string> {
  const key = join(dirname(file), `${kind}-${seconds}.wav`);
  const made = raws.get(key) ?? rawSound(key, kind, seconds);
  raws.set(key, made);
  const { raw, loudness } = await made;
  const set = `[0]volume=${(level - loudness).toFixed(2)}dB`;
  const bang = "[v];[1]aformat=channel_layouts=stereo[b];[v][b]amix=2:normalize=0";
  const cut = "alimiter=limit=0.97:attack=0.1:release=20:level=0";
  const graphs = `${set}${bangs ? bang : ""},${cut}`;
  const all = ["-i", raw, "-f", "lavfi", "-i", BANGS, "-filter_complex", graphs];
  await make([...all, "-t", String(seconds), ...AAC, file]);
  return file;
}
