// VD-208. What is this file? Either the facts every later step uses, or the one reason it cannot become an episode.
import { open } from "node:fs/promises";
import { caged, ToolFailed, type Limits } from "./cage.ts";
import { listen, type Heard } from "./heard.ts";
import { Refused } from "./jobs.ts";

export interface Shape {
  demuxer: string;
  /** As a viewer sees it: after rotation and with square pixels. */
  width: number;
  height: number;
}
export interface Video extends Shape {
  /** Stream numbers inside the file. */
  video: number;
  audio: number | null;
  /** Measured from the pictures themselves, not from the header. */
  seconds: number;
  /** The frame rate to deliver: 24, 25 or 30. */
  fps: number;
  /** How brightness is written: ordinary, or one of the two HDR ways that must be mapped down. */
  transfer: "sdr" | "smpte2084" | "arib-std-b67";
  /** The colour matrix of the pictures; an untagged file follows its size, as players do. */
  matrix: "bt709" | "smpte170m" | "bt2020nc";
  heard: Heard;
}

const LIMITS: Limits = { cpuS: 120, wallS: 180, memoryMb: 1024, fileMb: 1 };
const VIDEO = /^(h264|hevc|vp8|vp9|av1|mpeg4|prores)$/u;
const AUDIO = /^(aac|mp3|opus|vorbis|ac3|eac3|flac|alac|pcm_[sf](16|24|32)[lb]e)$/u;
const MAX_SECONDS = 1800.5; // half an hour, and the last picture of a rounded export
const MAX_EDGE = 4096;
const SLACK = 1.02; // 9:16 and 3:4 as encoders round them

/** The container, from the first bytes alone. */
export async function sniff(file: string): Promise<string | null> {
  const head = Buffer.alloc(12);
  const f = await open(file);
  try {
    await f.read(head, 0, 12, 0);
  } finally {
    await f.close();
  }
  if (/^(ftyp|moov|mdat|free|skip|wide)$/u.test(head.toString("latin1", 4, 8))) return "mov";
  const hex = head.toString("hex");
  if (hex.startsWith("1a45dfa3")) return "matroska";
  if (hex.startsWith("ffd8ff")) return "jpeg_pipe";
  if (hex.startsWith("89504e470d0a1a0a")) return "png_pipe";
  return /^52494646.{8}57454250$/u.test(hex) ? "webp_pipe" : null;
}

type Facts = Map<string, string>;
/** ffprobe on one file. Only a tool that gives up by itself tells of a damaged file; one that is killed or runs out of time
 * says nothing about it, and the attempt is made again. */
async function ask(file: string, dir: string, args: string[]): Promise<string> {
  try {
    const args2 = ["-v", "error", "-protocol_whitelist", "file", ...args, file];
    return (await caged({ tool: "ffprobe", args: args2, dir, limits: LIMITS })).stdout;
  } catch (error) {
    if (error instanceof ToolFailed && error.kind === "exit") throw new Refused("DAMAGED");
    throw error;
  }
}

const NAMES = "stream=codec_type,codec_name:stream_disposition=attached_pic";
const ALL =
  "stream=codec_type,codec_name,width,height,sample_aspect_ratio,duration,nb_frames,color_transfer,color_space" +
  ":stream_side_data=rotation:stream_disposition=attached_pic:stream_tags=DURATION";

/** One map per stream: name to value, as ffprobe prints them. */
export async function streams(
  file: string,
  dir: string,
  [demuxer, wanted = ALL]: [string, string?],
): Promise<Facts[]> {
  // The names stand in the header. For the rest ffprobe decodes the first pictures, with any decoder it has.
  const names = wanted === NAMES ? ["-nofind_stream_info"] : [];
  const args = [...names, "-f", demuxer, "-show_entries", wanted, "-of", "flat"];
  const text = await ask(file, dir, args);
  const found: Facts[] = [];
  for (const [, n, key, value] of text.matchAll(/^streams\.stream\.(\d+)\.(\S+?)="?(.*?)"?$/gmu)) {
    if (n === undefined || key === undefined || value === undefined) continue;
    const facts = (found[Number(n)] ??= new Map<string, string>());
    facts.set(key.replace("side_data_list.side_data.", "side."), value);
  }
  return found;
}

const number = (facts: Facts, key: string): number => Number(facts.get(key) ?? Number.NaN);

/** How often the picture is turned by 90 degrees; any other angle is not a phone's work. */
function quarterTurns(facts: Facts): number {
  const turn = [...facts].find(([key]) => key.endsWith(".rotation"))?.[1] ?? "0";
  const quarters = Math.abs(Number(turn)) / 90;
  if (!Number.isInteger(quarters)) throw new Refused("DAMAGED");
  return quarters;
}

/** Width and height as shown: square pixels, rotation applied. */
function shown(facts: Facts): [number, number] {
  const pixel = /^([1-9]\d*):([1-9]\d*)$/u.exec(facts.get("sample_aspect_ratio") ?? "");
  const stretch = pixel ? Number(pixel[1]) / Number(pixel[2]) : 1;
  const [w, h] = [Math.round(number(facts, "width") * stretch), number(facts, "height")];
  if (!(w >= 1 && h >= 1)) throw new Refused("DAMAGED");
  return quarterTurns(facts) % 2 === 1 ? [h, w] : [w, h];
}

/** The shape a viewer sees, or the reason it cannot be used. */
export function shapeOf(facts: Facts, minWidth: number): { width: number; height: number } {
  const [width, height] = shown(facts);
  if (Math.max(width, height) > MAX_EDGE) throw new Refused("TOO_LARGE");
  const ratio = width / height;
  if (ratio * SLACK < 9 / 16 || ratio / SLACK > 3 / 4) throw new Refused("NOT_VERTICAL");
  if (width < minWidth) throw new Refused("TOO_SMALL");
  return { width, height };
}

const near = (x: number) => x > 0.98 && Math.abs(x - Math.round(x)) < 0.02;
/** 24 and 25 stay, everything else becomes 30: a rate is kept when whole pictures are doubled or dropped evenly. */
export const deliveredRate = (rate: number): number =>
  [30, 25, 24].find((fps) => near(rate / fps) || near(fps / rate)) ?? 30;

const clock = (text = ""): number => {
  const [h = Number.NaN, m = 0, s = 0] = text.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

interface Timing {
  /** All pictures in the file, as the header counts them. */
  stored: number;
  /** The pictures a player shows. Trimmed without encoding, a file keeps the ones since the last key frame and hides them. */
  pictures: number;
  seconds: number;
  /** When the last picture ends, counted from the start of the file. */
  end: number;
}
/** Reads the times of the pictures themselves: a header can promise a length the file does not hold. */
async function timing(file: string, dir: string, [demuxer, stream]: [string, number]) {
  const picked = ["-select_streams", String(stream), "-read_intervals", "%+1860"];
  const shape = ["-show_entries", "packet=pts_time,duration_time,flags", "-of", "csv=p=0"];
  const text = await ask(file, dir, ["-f", demuxer, ...picked, ...shape]);
  let [stored, pictures, from, to] = [0, 0, Infinity, -Infinity];
  for (const [, at, long, flags = ""] of text.matchAll(/^([\d.-]+),([\d.]*)[^,\n]*,(\w+)/gmu)) {
    stored++;
    if (flags.includes("D")) continue;
    pictures++;
    from = Math.min(from, Number(at));
    to = Math.max(to, Number(at) + Number(long));
  }
  if (pictures === 0) throw new Refused("DAMAGED");
  return { stored, pictures, seconds: to - from, end: to };
}

function lengthOf(facts: Facts, { stored, seconds, end }: Timing): number {
  if (seconds > MAX_SECONDS) throw new Refused("TOO_LONG");
  const exact = number(facts, "duration");
  // An MP4 names the length of the track, a Matroska file the moment at which it ends.
  const [promised, held] = Number.isNaN(exact)
    ? [clock(facts.get("tags.DURATION")), end]
    : [exact, seconds];
  const short = promised - held > Math.max(0.5, promised * 0.02);
  if (short || stored < number(facts, "nb_frames") * 0.98 - 1) throw new Refused("DAMAGED");
  if (seconds < 0.99) throw new Refused("TOO_SHORT");
  return seconds;
}

function colours(facts: Facts, width: number): Pick<Video, "transfer" | "matrix"> {
  const transfer = facts.get("color_transfer");
  if (transfer === "smpte2084" || transfer === "arib-std-b67")
    return { transfer, matrix: "bt2020nc" };
  const tag = facts.get("color_space") ?? "";
  if (tag.startsWith("bt2020")) return { transfer: "sdr", matrix: "bt2020nc" };
  const old = /^(smpte170m|bt470bg)$/u.test(tag) || (tag !== "bt709" && width < 720);
  return { transfer: "sdr", matrix: old ? "smpte170m" : "bt709" };
}

/** The picture and the first sound this pipeline can read. */
function pick(all: Facts[]): { picture: Facts; sound: Facts | undefined } {
  const of = (type: string) => all.filter((s) => s.get("codec_type") === type);
  const [picture, hidden] = of("video").filter((s) => s.get("disposition.attached_pic") !== "1");
  if (!picture) throw new Refused("NOT_VIDEO");
  if (hidden) throw new Refused("TWO_VIDEOS"); // nobody would see or judge the second one
  const sound = of("audio").find((s) => AUDIO.test(s.get("codec_name") ?? ""));
  const unread = !sound && of("audio").length > 0;
  if (unread || !VIDEO.test(picture.get("codec_name") ?? "")) throw new Refused("CODEC");
  return { picture, sound };
}

export async function inspect(file: string, dir: string): Promise<Video> {
  const demuxer = await sniff(file);
  if (demuxer !== "mov" && demuxer !== "matroska") throw new Refused("NOT_VIDEO");
  pick(await streams(file, dir, [demuxer, NAMES]));
  const all = await streams(file, dir, [demuxer]);
  const { picture, sound } = pick(all);
  const { width, height } = shapeOf(picture, 360);
  const video = all.indexOf(picture);
  const audio = sound ? all.indexOf(sound) : null;
  const time = await timing(file, dir, [demuxer, video]);
  const seconds = lengthOf(picture, time);
  return {
    demuxer,
    width,
    height,
    video,
    audio,
    seconds,
    fps: deliveredRate(time.pictures / time.seconds),
    ...colours(picture, width),
    heard: await listen(file, { demuxer, audio, seconds }, dir),
  };
}
