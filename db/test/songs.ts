// Songs drawn by code: chords, a tune and a beat. Same seed, same song. No recording of anybody is in the repository.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import { SOUND_FILTER } from "../../apps/worker/dist/src/safety/sound.js";
import { dice } from "./clips.ts";

const RATE = 24_000;
const SCALES = [
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 8, 10],
];
interface Note {
  from: number;
  length: number;
  pitch: number;
  loud: number;
}
/** A note and its first overtones, struck and fading. Each sample is the one before, turned a little and a little weaker. */
function strike(out: Float32Array, { from, length, pitch, loud }: Note): void {
  const start = Math.round(from * RATE);
  const end = Math.min(out.length, start + Math.round(length * RATE));
  const fade = Math.exp(-2.5 / (length * RATE));
  for (let over = 1; over <= 4; over++) {
    const step = (2 * Math.PI * pitch * over) / RATE;
    const [c, s] = [fade * Math.cos(step), fade * Math.sin(step)];
    let [x, y] = [loud / over, 0];
    for (let i = start; i < end; i++) {
      out[i] = (out[i] ?? 0) + y * Math.min(1, ((i - start) * 60) / RATE);
      [x, y] = [x * c - y * s, x * s + y * c];
    }
  }
}
function* notes(roll: () => number, seconds: number): Generator<Note> {
  const beat = 60 / (80 + roll() * 70);
  const root = 110 * 2 ** (Math.floor(roll() * 12) / 12);
  const scale = SCALES[Math.floor(roll() * 2)] ?? [];
  const pitch = (step: number, octave: number): number =>
    root * 2 ** (octave + Math.floor(step / 7) + (scale[step % 7] ?? 0) / 12);
  for (let from = 0, n = 0; from < seconds; from += beat, n++) {
    const chord = Math.floor(roll() * 7);
    for (const third of n % 4 === 0 ? [0, 2, 4] : [])
      yield { from, length: beat * 4, pitch: pitch(chord + third, 1), loud: 0.08 };
    const tune = pitch(Math.floor(roll() * 14), 2);
    if (roll() < 0.8)
      yield { from, length: beat * (roll() < 0.3 ? 2 : 1), pitch: tune, loud: 0.16 };
  }
}
/** Mono samples from -1 to 1. */
export function song(seed: number, seconds: number): Float32Array {
  const out = new Float32Array(seconds * RATE);
  for (const note of notes(dice(seed), seconds)) strike(out, note);
  return out;
}

/** The song as the media worker leaves a file's sound for its print: 4,096 samples a second, two bytes each. */
export function plain(seed: number, seconds: number): Int16Array {
  const all = song(seed, seconds);
  return Int16Array.from({ length: seconds * 4096 }, (_, i) => {
    const at = Math.round((i * RATE) / 4096);
    return 20_000 * (((all[at] ?? 0) + (all[at + 1] ?? 0) + (all[at + 2] ?? 0)) / 3);
  });
}

/** Writes samples as a WAV file. */
export async function wav(file: string, samples: Float32Array): Promise<string> {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + samples.length * 2, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(samples.length * 2, 40);
  const body = new Int16Array(samples.length);
  for (let i = 0; i < body.length; i++)
    body[i] = Math.max(-1, Math.min(1, (samples[i] ?? 0) * 0.7)) * 32_767;
  await writeFile(file, Buffer.concat([head, Buffer.from(body.buffer)]));
  return file;
}
/** Runs ffmpeg with these arguments. */
export async function tool(...args: string[]): Promise<void> {
  const child = spawn("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
  const [code] = await once(child, "close");
  if (code !== 0) throw new Error(`ffmpeg ended with ${String(code)}`);
}
/** The sound of a file as the media worker leaves it for its print. */
export async function heardIn(file: string): Promise<Int16Array> {
  await tool("-i", file, "-af", SOUND_FILTER, "-f", "s16le", `${file}.s16`);
  const { buffer, byteOffset, length } = await readFile(`${file}.s16`);
  return new Int16Array(buffer.slice(byteOffset, byteOffset + length));
}
