// VD-215 and VD-223 for a cover: judged first, and only a cover that passed is written to a public address.
import { checkCover, writeCovers } from "./cover.ts";
import { refuseStill } from "./held.ts";
import { confirm, describe, digestOf, send } from "./pack.ts";
import { reserve } from "./room.ts";
import type { Task } from "./task.ts";

/** The upload, its clean copy and the four sizes. */
const ROOM = 300_000_000;
/** An own picture must be 640 wide. One of ours comes from an episode that may be smaller. */
const leastWidth = (key: string): number => (key.startsWith("p/") ? 360 : 640);

export async function makeCover(task: Task): Promise<string> {
  const { dir, signal, job, shop } = task;
  await reserve(dir, job.asset.bytes + ROOM, shop);
  const { file, sha256 } = await task.master();
  const least = leastWidth(job.asset.object_key);
  task.report("judge", 30);
  const { verdict, size } = await checkCover(shop.judge, file, { dir, signal, least });
  await refuseStill(task);
  if ((await task.judged(sha256, verdict)) !== "pass") return task.close(null);
  task.report("convert", 60);
  const files = await describe(dir, await writeCovers({ dir, signal }));
  const place = await task.open();
  await send(place, files);
  await confirm(place, files);
  const { w: width, h: height } = size;
  const sizes = Object.keys(files).map((name) => Number.parseInt(name, 10));
  const manifest = { v: 1, width, height, sizes: sizes.sort((a, b) => a - b) };
  return task.close({ files, digest: digestOf(files), manifest, width, height, notes: [] });
}
