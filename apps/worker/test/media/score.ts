// VD-314.10: how clean 360 looks on a phone. Every clip of a folder goes through the worker's own conversion, and an ffmpeg that
// holds VMAF scores the result with the phone model against the clip. Prints rows for benchmarks/drama/player.csv.
//   SCORE_TOOL=<an ffmpeg with libvmaf> SCORE_CLIPS=<folder of upright clips, 1080 wide> node apps/worker/dist/test/media/score.js
import assert from "node:assert/strict";
import { chmod, copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import { loadavg, tmpdir } from "node:os";
import { basename, join } from "node:path";
import { lengthOf } from "../../src/media/convert.ts";
import { convertedOnce } from "./converted.ts";
import { run } from "./files.ts";
import { list, weights } from "./probe.ts";

const MARK = { w: 360, score: 75, kbps: 450 };
const PHONE = "version=vmaf_v0.6.1\\:enable_transform=true";

interface Scored {
  name: string;
  score: number;
  kbps: number;
}
async function scored(tool: string, file: string, dir: string): Promise<Scored> {
  const made = await convertedOnce(
    dir,
    (to) => copyFile(file, to),
    (rungs) => rungs.filter(({ w }) => w === MARK.w),
  );
  const { width, height } = made.video;
  const playlist = list(dir, MARK.w);
  const start = "setpts=PTS-STARTPTS,format=yuv420p";
  const graph =
    `[0:v]scale=${width}:${height}:flags=bicubic,${start}[made];[1:v]${start}[clip];` +
    `[made][clip]libvmaf=model='${PHONE}':n_threads=4`;
  const inputs = ["-allowed_extensions", "ALL", "-i", playlist, "-i", file];
  const { stderr } = await run(tool, ["-nostdin", ...inputs, "-lavfi", graph, "-f", "null", "-"]);
  const score = Number(/VMAF score: ([\d.]+)/u.exec(stderr)?.[1] ?? 0);
  const kbps =
    (await weights(playlist, "v:0")) / lengthOf(made.renditions[0]?.segments ?? []) / 1000;
  return { name: basename(file, ".mp4"), score, kbps };
}

const clean = ({ score, kbps }: Scored): boolean => score >= MARK.score && kbps <= MARK.kbps;
const row = (one: Scored, what: string): string => {
  const { name, score, kbps } = one;
  const told = `${score.toFixed(1)} at ${kbps.toFixed(0)} kbit/s`;
  const [load = 0] = loadavg();
  const limit = `at least ${MARK.score} with at most ${MARK.kbps} kbit/s`;
  return `360 ${name},VD-314.10,"${what}",${told},${limit},${load.toFixed(1)},${clean(one) ? "ok" : "over"}`;
};

async function main(): Promise<void> {
  const { SCORE_TOOL: tool = "", SCORE_CLIPS: folder = "" } = process.env;
  const root = await mkdtemp(join(tmpdir(), "score-"));
  await chmod(root, 0o711);
  const all: Scored[] = [];
  const clips = (await readdir(folder)).filter((name) => name.endsWith(".mp4")).sort();
  for (const clip of clips) {
    const one = await scored(tool, join(folder, clip), join(root, basename(clip, ".mp4")));
    all.push(one);
    console.log(row(one, "VMAF phone score of a clip of 8 s"));
  }
  const [worst] = all.toSorted((a, b) => a.score - b.score);
  if (worst) console.log(row({ ...worst, name: `lowest of ${all.length} clips` }, worst.name));
  await rm(root, { recursive: true });
  const below = all.filter((one) => !clean(one)).map(({ name }) => name);
  assert.deepEqual(below, [], "clips that do not look clean at 360");
}
void main();
