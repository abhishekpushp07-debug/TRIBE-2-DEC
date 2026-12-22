// VD-624.07. A picture or a clip beside a question to our staff comes from a stranger and is opened by our own people. So nobody
// sees what was sent: this worker draws it again, keeps that under a new name, and takes the sent file out of the store.
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { caged, jobFolder, source, ToolFailed, words } from "./cage.ts";
import { sniff, streams } from "./inspect.ts";
import { Refused, type Tx } from "./jobs.ts";
import { jpeg } from "./jpeg.ts";
import type { Store } from "./store.ts";

interface Bench {
  tx: Tx;
  store: Pick<Store, "get" | "put" | "remove">;
  root: string;
  log: (msg: string, facts: Record<string, unknown>) => void;
}
interface File {
  id: string;
  ticket_id: string;
  type: string;
  sent_key: string;
  state: "sending" | "checking" | "ready" | "refused";
  tries: number;
  /** The lease as text: each later write names it, so a late worker changes nothing. */
  lease: string;
}
interface Work {
  dir: string;
  signal: AbortSignal;
}
interface Clean {
  /** Its name in the job's folder, or in the store. */
  out: string;
  type: "image/jpeg" | "video/mp4";
}

/** The first and three more: after 30 seconds, 2 minutes and 8 minutes (ruling 67). */
const TRIES = 4;
const LONGEST_S = 120;
/** Below the lease of five minutes, with room for both ways to the store. */
const CLIP = { cpuS: 600, wallS: 200, memoryMb: 2500, fileMb: 200 };
const CLAIM = `update app.ticket_files set tries = tries + 1, lease_until = now() + interval '5 minutes' where id = (
    select f.id from app.ticket_files f where f.sent_key is not null and (f.state <> 'sending' or f.created_at < now() - interval '1 day')
      and (f.lease_until is null or f.lease_until < now()) order by f.created_at limit 1 for update skip locked)
  returning id, ticket_id, type, sent_key, state, tries, lease_until::text as lease`;
const MINE = "where id = $1 and lease_until = $2::timestamptz";
const AGAIN = `update app.ticket_files set lease_until = now() + interval '30 seconds' * power(4, (tries - 1) % 3) ${MINE}`;
const inside = (most: number) =>
  `scale=w='min(iw,${most})':h='min(ih,${most})':force_original_aspect_ratio=decrease`;

async function drawPicture(file: string, work: Work): Promise<Clean> {
  const demuxer = await sniff(file);
  if (demuxer?.endsWith("_pipe") !== true) throw new Refused("NOT_PICTURE");
  const shot = { input: source(demuxer, file), filter: inside(2048), out: "clean.jpg" };
  await jpeg({ ...shot, mostBytes: 2_000_000 }, work);
  return { out: "clean.jpg", type: "image/jpeg" };
}

async function drawClip(file: string, { dir, signal }: Work): Promise<Clean> {
  const demuxer = await sniff(file);
  if (demuxer !== "mov" && demuxer !== "matroska") throw new Refused("NOT_VIDEO");
  const only = "-map 0:v:0 -map 0:a:0? -map_metadata -1 -map_chapters -1";
  const how = "-c:v libx264 -threads 4 -preset veryfast -crf 26 -pix_fmt yuv420p -fpsmax 30";
  await caged({
    tool: "ffmpeg",
    args: [
      ...words("-nostdin -v error -y"),
      ...source(demuxer, file),
      ...words(`${only} -t ${LONGEST_S + 1} -vf`),
      `${inside(1280)}:force_divisible_by=2,setsar=1`,
      ...words(`${how} -c:a aac -b:a 96k -ac 2 -movflags +faststart -f mp4 clean.mp4`),
    ],
    dir,
    limits: CLIP,
    signal,
  });
  const [picture] = await streams(join(dir, "clean.mp4"), dir, ["mov"]);
  if (Number(picture?.get("duration")) > LONGEST_S + 0.5) throw new Refused("TOO_LONG");
  return { out: "clean.mp4", type: "video/mp4" };
}

/** What may be seen, or the reason why nothing of it can be. */
async function draw(type: string, file: string, work: Work): Promise<Clean> {
  try {
    return await (type.startsWith("image/") ? drawPicture : drawClip)(file, work);
  } catch (error) {
    if (error instanceof ToolFailed && error.kind === "exit") throw new Refused("DAMAGED");
    throw error;
  }
}

/** What became of the file. False when it is not this worker's any more: another one has it, or the question has gone. */
async function settle({ tx }: Bench, { id, lease }: File, end: Clean | Refused): Promise<boolean> {
  const [set, facts] =
    end instanceof Refused
      ? ["state = 'refused', reason = $3", [end.reason]]
      : ["state = 'ready', clean_key = $3, type = $4", [end.out, end.type]];
  const sql = `update app.ticket_files set ${set} ${MINE} and state = 'checking'`;
  return (await tx((c) => c.query(sql, [id, lease, ...facts]))).rowCount === 1;
}
async function keep(bench: Bench, file: File, signal: AbortSignal): Promise<boolean> {
  const { store, root } = bench;
  const dir = join(root, `${file.id}-${file.tries}`);
  try {
    await jobFolder(dir);
    const sent = join(dir, "sent");
    await store.get(file.sent_key, sent);
    const { out, type } = await draw(file.type, sent, { dir, signal });
    const key = `m/${file.ticket_id}/${randomUUID()}`;
    await store.put(key, join(dir, out), type);
    const mine = await settle(bench, file, { out: key, type });
    if (!mine) await store.remove(key);
    return mine;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
async function look(bench: Bench, file: File, signal: AbortSignal): Promise<boolean> {
  try {
    if (file.tries > TRIES) throw new Refused("CONVERSION_FAILED");
    return await keep(bench, file, signal);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    return settle(bench, file, error);
  }
}

/** One file: looked at, or cleared away. False when none waits. */
async function next(bench: Bench, signal: AbortSignal): Promise<boolean> {
  const { tx, store, log } = bench;
  const file = (await tx((c) => c.query<File>(CLAIM))).rows[0];
  if (file === undefined) return false;
  const { id, lease, state, sent_key } = file;
  try {
    if (state === "checking" && !(await look(bench, file, signal))) return true;
    await store.remove(sent_key);
    // A file that never arrived takes its row along, unless its creator has just begun again.
    const end =
      state === "sending"
        ? `delete from app.ticket_files ${MINE} and state = 'sending' and created_at < now() - interval '1 day'`
        : `update app.ticket_files set sent_key = null, lease_until = null ${MINE}`;
    await tx((c) => c.query(end, [id, lease]));
  } catch (error) {
    if (signal.aborted) return false; // the next worker takes it when the lease has ended
    await tx((c) => c.query(AGAIN, [id, lease]));
    log("ticket_file_failed", { file: id, error: error instanceof Error ? error.name : "error" });
  }
  return true;
}

const POLL_MS = 500;
/** A line of the media role. Without the store that phones send to, no file can come. */
export const ticketFiles =
  (
    { store, ...rest }: Omit<Bench, "store"> & { store: Bench["store"] | null },
    stop: AbortSignal,
  ) =>
  async (): Promise<number> =>
    store !== null && (await next({ store, ...rest }, stop)) ? 0 : POLL_MS;
