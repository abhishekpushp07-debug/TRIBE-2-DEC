// VD-206 to VD-216 for an episode or a trailer. 360 first, for its creator alone; then the judge; then the rest.
import { finish, named, type Made } from "./finish.ts";
import { inspect } from "./inspect.ts";
import { confirm, describe, send, type Files, type Place } from "./pack.ts";
import { qualities } from "./qualities.ts";
import { reserve } from "./room.ts";
import { shows } from "./same.ts";
import type { Result, Task } from "./task.ts";
import { view } from "./view.ts";

/** More than all five qualities, pictures and checks take for each second of video. */
const BYTES_A_SECOND = 1_100_000;
const IPTC = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";

/** Our own mark on a video made with AI: the word for people, the IPTC address for programs, and which episode it is. */
const label = ({ job: { asset } }: Task): string =>
  `Made with AI. ${IPTC} tribe:${asset.kind}:${asset.episode_id ?? asset.id}`;

/** Turns progress inside one step into progress of the whole job. */
const between =
  (task: Task, step: Parameters<Task["report"]>[0], [from, to]: [number, number]) =>
  (share: number): void => {
    task.report(step, from + (to - from) * share);
  };

/** Checks, packs, uploads and reads back. `sent` is already in the store. */
async function packed(task: Task, made: Made, [place, sent]: [Place, Files]): Promise<Result> {
  const key = made.lock?.key.toString("hex");
  if (!(await shows({ ...made, key }))) throw new Error("a quality does not show what was judged");
  task.report("pack", 86);
  const { files, digest, manifest } = await finish(made);
  await send(place, Object.fromEntries(Object.entries(files).filter(([name]) => !(name in sent))));
  task.report("verify", 95);
  await confirm(place, files);
  const { duration_ms: durationMs, width, height } = manifest;
  return { files, digest, manifest, durationMs, width, height, notes: [] };
}

export async function makeVideo(task: Task): Promise<string> {
  const { dir, signal, job, shop } = task;
  await reserve(dir, job.asset.bytes, shop);
  const { file, sha256, ai } = await task.master();
  const video = await inspect(file, dir);
  await reserve(dir, job.asset.bytes + video.seconds * BYTES_A_SECOND, shop);
  const plan = await qualities([file, video], { dir, signal, tag: ai ? label(task) : null });
  const first = await plan.make("first", between(task, "convert", [12, 25]));
  const place = await task.open();
  // What is sealed at the end has no early look: no address is ever written twice.
  const sealed = job.asset.locked === true && shop.seal !== "";
  const sent = sealed ? {} : await describe(dir, first.flatMap(named));
  await send(place, sent);
  if (!sealed) await task.preview();
  const onProgress = between(task, "judge", [25, 45]);
  const { verdict, posters } = await view(shop.judge, [file, video], { dir, signal, onProgress });
  if ((await task.judged(sha256, verdict)) === "block") return task.close(null);
  const rest = await plan.make("rest", between(task, "convert", [45, 85]));
  const renditions = [...first, ...rest].sort((a, b) => a.w - b.w);
  const { skipped, loudness, notes } = plan;
  const lock = sealed ? await plan.seal(renditions, [shop.seal, job.asset.drama_id]) : null;
  const made = { dir, video, renditions, skipped, loudness, posters, lock, signal };
  return task.close({ ...(await packed(task, made, [place, sent])), notes });
}
