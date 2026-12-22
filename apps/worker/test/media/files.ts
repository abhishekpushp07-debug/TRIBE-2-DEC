// Files for the media tests: a scratch folder that removes itself, and small clips made by ffmpeg on the spot.
import { execFile } from "node:child_process";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";
import { promisify } from "node:util";

/** A folder for one test file, removed when the file ends. Call it at the top level of the test file. */
export async function scratch(tag: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), `media-${tag}-`));
  await chmod(dir, 0o711); // the tools run as another user and must be able to pass through
  after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

/** A web server of ours that counts its callers: a tool that opens a stranger's file must never be one. */
export async function lure(): Promise<{ url: string; calls: () => number; close: () => void }> {
  let calls = 0;
  const server = createServer((_, res) => {
    calls++;
    res.end("x");
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("no port");
  return {
    url: `http://127.0.0.1:${address.port}`,
    calls: () => calls,
    close: () => server.close(),
  };
}

export const run = promisify(execFile);
/** ffmpeg as a test tool, outside the cage. */
export async function ffmpeg(args: string): Promise<void> {
  await run("ffmpeg", ["-v", "error", "-y", ...args.split(" ")]);
}

export interface Clip {
  size?: string;
  rate?: string;
  seconds?: number;
  picture?: string;
  /** ffmpeg input for the sound; null leaves the clip without a sound track. */
  sound?: string | null;
  /** Codec and container options, before the file name. */
  out?: string;
}

const PLAIN = {
  size: "360x640",
  rate: "30",
  seconds: 2,
  picture: "testsrc2",
  sound: "sine=frequency=440",
  out: "-c:v libx264 -preset ultrafast -c:a aac",
};
/** A small clip with a moving picture and a tone. The file name carries the container. */
export async function clip(file: string, about: Clip = {}): Promise<string> {
  const { size, rate, seconds, picture, sound, out } = { ...PLAIN, ...about };
  const heard = sound === null ? "" : ` -f lavfi -i ${sound}`;
  await ffmpeg(
    `-f lavfi -i ${picture}=size=${size}:rate=${rate}${heard} -t ${seconds} ${out} ${file}`,
  );
  return file;
}

export async function save(file: string, bytes: Buffer | string): Promise<string> {
  await writeFile(file, bytes);
  return file;
}
