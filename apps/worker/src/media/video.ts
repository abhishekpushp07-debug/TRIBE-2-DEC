// VD-206 to VD-216 for an episode or a trailer. 360 first, for its creator alone; then the judge and the
// comparison with other files; then the rest.
import { early, packed } from "./finish.ts";
import { inspect } from "./inspect.ts";
import { qualities } from "./qualities.ts";
import { compare, listed } from "./reprint.ts";
import { reserve } from "./room.ts";
import type { Task } from "./task.ts";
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

export async function makeVideo(task: Task): Promise<string> {
  const { dir, signal, job, shop } = task;
  await reserve(dir, job.asset.bytes, shop);
  const { file, sha256, ai } = await task.master();
  if (await listed(task, sha256)) return task.close(null);
  const video = await inspect(file, dir);
  await reserve(dir, job.asset.bytes + video.seconds * BYTES_A_SECOND, shop);
  const plan = await qualities([file, video], { dir, signal, tag: ai ? label(task) : null });
  const first = await plan.make("first", between(task, "convert", [12, 25]));
  const place = await task.open();
  const sent = await early(place, first);
  await task.preview();
  const onProgress = between(task, "judge", [25, 45]);
  const { verdict, posters } = await view(shop.judge, [file, video], { dir, signal, onProgress });
  if ((await task.judged(sha256, verdict)) === "block") return task.close(null);
  await compare(task, sha256);
  const rest = await plan.make("rest", between(task, "convert", [45, 85]));
  const renditions = [...first, ...rest].sort((a, b) => a.w - b.w);
  const { skipped, loudness, notes } = plan;
  const made = { dir, video, renditions, skipped, loudness, posters, signal };
  const { files, digest, manifest } = await packed(task.report, made, [place, sent]);
  const { duration_ms: durationMs, width, height } = manifest;
  return task.close({ files, digest, manifest, durationMs, width, height, notes });
}
