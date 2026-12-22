// Small moving pictures drawn by code, and the ten ways a thief changes a copy. Same seed, same clip.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [W, H, FPS] = [90, 160, 4];
/** A repeatable stream of numbers from 0 to 1. */
export function dice(seed: number): () => number {
  let a = seed * 0x9e37_79b1;
  return () => {
    a = Math.trunc(a + 0x6d2b_79f5);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
interface Spot {
  x: number;
  y: number;
  r: number;
  light: number;
  dx: number;
  dy: number;
}
interface Scene {
  frames: number;
  low: number;
  slope: number;
  spots: Spot[];
}
function scene(roll: () => number): Scene {
  const spots = Array.from({ length: 9 }, () => ({
    x: roll() * W,
    y: roll() * H,
    r: 8 + roll() * 34,
    light: roll() * 240 - 120,
    dx: roll() * 0.6 - 0.3,
    dy: roll() * 0.6 - 0.3,
  }));
  return {
    frames: Math.round((2 + roll() * 4) * FPS),
    low: 50 + roll() * 110,
    slope: roll() - 0.5,
    spots,
  };
}
/** Adds the light of one spot to the points it reaches. */
function shine(sum: Float64Array, { x, y, r, light }: Spot, [w, h]: [number, number]): void {
  const [left, right] = [Math.max(0, ((x - r) * w) / W), Math.min(w, ((x + r) * w) / W)];
  const [top, bottom] = [Math.max(0, ((y - r) * h) / H), Math.min(h, ((y + r) * h) / H)];
  for (let j = Math.floor(top); j < bottom; j++)
    for (let i = Math.floor(left); i < right; i++) {
      const far = (((i * W) / w - x) ** 2 + ((j * H) / h - y) ** 2) / r ** 2;
      if (far < 1) sum[j * w + i] = (sum[j * w + i] ?? 0) + light * (1 - far);
    }
}
/** The scene at one moment, `w` by `h` points of it. */
function draw({ low, slope, spots }: Scene, t: number, size: [number, number] = [W, H]): Buffer {
  const [w, h] = size;
  const sum = new Float64Array(w * h);
  for (let j = 0; j < h; j++) sum.fill(low + (slope * j * H) / h, j * w, (j + 1) * w);
  for (const s of spots) shine(sum, { ...s, x: s.x + s.dx * t, y: s.y + s.dy * t }, size);
  const out = Buffer.alloc(w * h);
  for (const [i, light] of sum.entries()) out[i] = Math.max(0, Math.min(255, light));
  return out;
}
/** `seconds` of scenes that change every two to six seconds. */
export function* film(seed: number, seconds: number): Generator<Buffer> {
  const roll = dice(seed);
  let left = seconds * FPS;
  while (left > 0) {
    const s = scene(roll);
    for (let t = 0; t < s.frames && left > 0; t++, left--) yield draw(s, t);
  }
}

/** One picture a second of the same film, as small and grey as the media worker leaves them for a print. */
export function stills(seed: number, seconds: number): Buffer {
  const roll = dice(seed);
  const out: Buffer[] = [];
  let at = 0;
  while (out.length < seconds) {
    const s = scene(roll);
    for (let t = (FPS - (at % FPS)) % FPS; t < s.frames; t += FPS) out.push(draw(s, t, [64, 64]));
    at += s.frames;
  }
  return Buffer.concat(out.slice(0, seconds));
}

async function ffmpeg(args: string[], frames: Iterable<Buffer> = []): Promise<void> {
  const child = spawn("ffmpeg", ["-v", "error", "-y", ...args], {
    stdio: ["pipe", "inherit", "inherit"],
  });
  const done = once(child, "close");
  for (const f of frames) if (!child.stdin.write(f)) await once(child.stdin, "drain");
  child.stdin.end();
  const [code] = await done;
  if (code !== 0) throw new Error(`ffmpeg ended with ${String(code)}`);
}
const RAW = [
  "-f",
  "rawvideo",
  "-pix_fmt",
  "gray",
  "-s",
  `${String(W)}x${String(H)}`,
  "-r",
  String(FPS),
  "-i",
  "-",
];
const X264 = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-threads", "1"];

/** Ten kinds of change, as a filter and a quality. */
export const CHANGES: Record<string, { filter: string; crf: number }> = {
  "re-encoded": { filter: "null", crf: 38 },
  smaller: { filter: "scale=54:96", crf: 30 },
  cropped: { filter: "crop=iw*0.9:ih*0.9,scale=90:160", crf: 28 },
  border: { filter: "scale=80:142,pad=90:160:5:9", crf: 28 },
  logo: { filter: "drawbox=x=4:y=4:w=30:h=14:color=white:t=fill", crf: 28 },
  text: { filter: "drawbox=x=0:y=130:w=90:h=18:color=black:t=fill", crf: 28 },
  "1.1 speed": { filter: "setpts=PTS/1.1", crf: 28 },
  mirrored: { filter: "hflip", crf: 28 },
  "new intro": { filter: "tpad=start_duration=6:color=gray", crf: 28 },
  "30 s part": { filter: "trim=start=7:duration=30,setpts=PTS-STARTPTS", crf: 28 },
};
/** The ten kinds of the plan (VD-711.05) by the change that makes them. A logo and a line of text take turns; the dubbed one
 * keeps the pictures. */
export const kinds = (work: number): Record<string, string> => ({
  "re-encoded": "re-encoded",
  360: "smaller",
  "10% crop": "cropped",
  border: "border",
  "logo or text": work % 2 === 0 ? "text" : "logo",
  "1.1 speed": "1.1 speed",
  mirrored: "mirrored",
  "new intro": "new intro",
  "30 s part": "30 s part",
  "dubbed sound": "original",
});
/** Encodes the frames once per change; returns the files. */
export async function copies(
  dir: string,
  frames: Iterable<Buffer>,
  names: string[],
): Promise<string[]> {
  const files = names.map((name) => join(dir, `${name.replaceAll(/\W/g, "")}.mp4`));
  const marks = names.map((_, i) => `[s${String(i)}]`);
  const chains = names.map(
    (name, i) => `[s${String(i)}]${CHANGES[name]?.filter ?? "null"}[o${String(i)}]`,
  );
  const graph = [`[0:v]split=${String(names.length)}${marks.join("")}`, ...chains].join(";");
  const outputs = names.flatMap((name, i) => [
    "-map",
    `[o${String(i)}]`,
    ...X264,
    "-crf",
    String(CHANGES[name]?.crf ?? 23),
    String(files[i]),
  ]);
  await ffmpeg([...RAW, "-filter_complex", graph, ...outputs], frames);
  return files;
}
/** What the media worker leaves behind: one folder per file with the pictures a print is made from. */
export async function pictures(files: string[], filter: string): Promise<string[]> {
  const dirs = files.map((f) => f.replace(/\.mp4$/, ""));
  await Promise.all(dirs.map((d) => mkdir(d, { recursive: true })));
  const outputs = dirs.flatMap((d, i) => [
    "-map",
    `${String(i)}:v`,
    "-vf",
    filter,
    "-f",
    "rawvideo",
    join(d, "print.gray"),
  ]);
  await ffmpeg([...files.flatMap((f) => ["-i", f]), ...outputs]);
  return dirs;
}
/** A new empty folder; the caller removes it. */
export const folder = (): Promise<string> => mkdtemp(join(tmpdir(), "clips-"));
