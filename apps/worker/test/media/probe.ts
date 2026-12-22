// Reads a finished rendition back with ffprobe, as a player would meet it.
import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
async function ask(playlist: string, args: string): Promise<string[]> {
  const { stdout } = await run("ffprobe", ["-v", "error", ...args.split(" "), playlist]);
  return stdout.split("\n").filter((line) => line !== "");
}

/** The first stream of a kind as "name=value" lines. */
export const facts = (playlist: string, stream: string): Promise<string[]> =>
  ask(
    playlist,
    `-select_streams ${stream} -show_streams -show_entries stream_side_data=rotation -of default=nw=1`,
  );

/** Seconds of every key frame after the first. */
export async function keyTimes(playlist: string): Promise<number[]> {
  const lines = await ask(
    playlist,
    "-select_streams v:0 -show_entries packet=pts_time,flags -of csv=p=0",
  );
  const keys = lines.filter((line) => line.includes("K")).map((line) => Number(line.split(",")[0]));
  return keys.map((at) => Math.round((at - (keys[0] ?? 0)) * 1000) / 1000);
}

export async function pictures(playlist: string): Promise<number> {
  const packets = "-select_streams v:0 -show_entries packet=pts_time -of csv=p=0";
  return (await ask(playlist, packets)).length;
}

/** Integrated loudness in LUFS. */
export async function lufs(dir: string): Promise<number> {
  const args = "-hide_banner -nostats -i index.m3u8 -vn -af ebur128=framelog=quiet -f null -";
  const { stderr } = await run("ffmpeg", args.split(" "), { cwd: dir });
  return Number(/I:\s+(-?[\d.]+) LUFS/u.exec(stderr.slice(stderr.lastIndexOf("Summary")))?.[1]);
}

export const list = (dir: string, w: number): string => join(dir, String(w), "index.m3u8");

/** Bytes a player must have before the first picture can be decoded. */
export async function firstPicture(file: string): Promise<number> {
  const [first = ""] = await ask(
    file,
    "-select_streams v:0 -show_entries packet=pos,size -of csv=p=0",
  );
  const [size = 0, pos = 0] = first.split(",").map(Number);
  return size + pos;
}
