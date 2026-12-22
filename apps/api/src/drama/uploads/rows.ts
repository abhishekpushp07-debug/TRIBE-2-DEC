// VD-202 to VD-205. The upload's row, always read and written as its owner. No network here.
import type { PoolClient } from "pg";
import type { ErrorCode } from "@tribe/policy";
import { UPLOAD_PART_BYTES, type UploadFile, type UploadPart } from "@tribe/validators";
import { refusal } from "../shared";

/** Ends a request with one catalogued problem and rolls back what it had begun. */
export class Refusal extends Error {
  override name = "Refusal";
  readonly code: ErrorCode;
  readonly extra: Record<string, unknown>;
  constructor(code: ErrorCode, extra: Record<string, unknown> = {}) {
    super(code);
    this.code = code;
    this.extra = extra;
  }
}
/** The refusal an error stands for: our own, or a rule of the database (0036). */
export function refusalIn(error: unknown): Refusal | undefined {
  if (error instanceof Refusal) return error;
  const code = refusal(error);
  return code && new Refusal(code);
}

export interface Upload {
  id: string;
  drama_id: string;
  episode_id: string | null;
  kind: UploadFile["kind"];
  /** An upload whose time is over reads as expired, also before the sweep has seen it. */
  state: string;
  reason: string | null;
  /** What the inspection noted: a code and its numbers, such as SOUND_ENDS 45.2. */
  notes: string[];
  type: UploadFile["type"];
  bytes: number;
  /** One place for each part; null until its address is asked for. */
  checksums: (string | null)[];
  object_key: string;
  upload_id: string | null;
  /** Seconds since the store was last asked to join the parts. */
  joining_for: number | null;
  expires_at: Date;
  step: string | null;
  percent: number | null;
}

const UNFINISHED = 100;
const TRAVELLING = 4;
// A published drama shows its ready files to everyone, so ownership is asked for by name and not left to row security.
const OWN = "owner_id = (select app.me())";
const MINE = `id = $1 and ${OWN}`;
const OPEN = "state = 'uploading' and expires_at > now()";

async function find(c: PoolClient, which: string, id: string): Promise<Upload[]> {
  const { rows } = await c.query<Upload>(
    `select m.id, m.drama_id, m.episode_id, m.kind, m.reason, m.notes, m.content_type as type, m.bytes::float8 as bytes,
       case when m.state = 'uploading' and m.expires_at <= now() then 'expired' else m.state end as state,
       m.checksums, m.object_key, m.upload_id, m.expires_at, j.step, j.percent,
       extract(epoch from now() - m.joining_at)::float8 as joining_for
     from (select * from app.media_assets where ${OWN} and ${which}) m
     left join app.media_jobs j on j.asset_id = m.id and j.generation = m.generation order by m.id`,
    [id],
  );
  return rows;
}
export const readUpload = async (c: PoolClient, id: string): Promise<Upload | null> =>
  (await find(c, "id = $1", id))[0] ?? null;
/** All uploads of one start, in the order of its files. created_at leads to them through the owner's index. */
export const readStart = (c: PoolClient, id: string): Promise<Upload[]> =>
  find(
    c,
    "start_id = $1 and created_at = (select created_at from app.media_assets where id = $1)",
    id,
  );

async function checkTarget(c: PoolClient, drama: string, episodes: string[]): Promise<void> {
  const { rows } = await c.query<{ state: string }>(
    `select state from app.dramas where ${MINE}
     union all select state from app.episodes where ${OWN} and drama_id = $1 and id = any ($2)`,
    [drama, episodes],
  );
  if (rows.length !== 1 + new Set(episodes).size) throw new Refusal("NOT_FOUND");
  if (rows.some(({ state }) => state === "removed")) throw new Refusal("REMOVED_BY_PLATFORM");
}
/** The creator's own calls wait for each other here, so two of them never see the same free place. */
async function lockChannel(c: PoolClient): Promise<void> {
  const channel = await c.query(
    `select from app.channels where ${OWN} and state = 'active' for no key update`,
  );
  if (channel.rowCount === 0) throw new Refusal("REMOVED_BY_PLATFORM");
}

interface Quota {
  unfinished: number;
  today: number;
  first: Date | null;
  per_day: number;
  paused_until: Date | null;
}
/**
 * Counted, never stored: a finished, cancelled or dead upload gives its place back by itself. How many a day somebody may
 * start follows from their record (app.upload_limit, VD-708.09).
 */
async function checkQuota(c: PoolClient, more: number): Promise<void> {
  const { rows } = await c.query<Quota>(
    `select (select count(*)::int from app.media_assets where ${OWN} and ${OPEN}) as unfinished, d.today, d.first, l.per_day, l.paused_until
     from app.upload_limit() l, (select count(*)::int as today, min(created_at) as first from app.media_assets
       where ${OWN} and created_at > now() - interval '1 day') d`,
  );
  const [quota] = rows;
  if (!quota || quota.per_day === 0)
    throw new Refusal("CHANNEL_PAUSED", { until: quota?.paused_until ?? null });
  if (quota.unfinished + more > UNFINISHED)
    throw new Refusal("UPLOAD_LIMIT", { unfinished_max: UNFINISHED });
  if (quota.today + more <= quota.per_day) return;
  const again = quota.first && new Date(quota.first.getTime() + 86_400_000);
  throw new Refusal("UPLOAD_LIMIT", { day_max: quota.per_day, again_at: again });
}

const CHANGES = 3;
/** A released episode gets a new video three times a day at most, each with its reason. One that failed does not count. */
async function checkChanges(c: PoolClient, files: readonly UploadFile[]): Promise<void> {
  const { rows } = await c.query<{ id: string; sent: number }>(
    `select e.id, (select count(*)::int from app.media_assets m where m.episode_id = e.id and m.created_at > e.published_at
       and m.created_at > now() - interval '1 day' and m.state not in ('expired', 'rejected', 'failed')) as sent
     from app.episodes e where e.id = any ($1) and e.published_at is not null`,
    [files.flatMap((file) => file.episode_id ?? [])],
  );
  for (const { id, sent } of rows) {
    const mine = [...files.entries()].filter(([, file]) => file.episode_id === id);
    const silent = mine.filter(([, file]) => file.why === undefined);
    const issues = silent.map(([i]) => ({ path: `files.${i}.why`, code: "required" }));
    if (issues.length > 0) throw new Refusal("VALIDATION_FAILED", { issues });
    if (sent + mine.length > CHANGES) throw new Refusal("UPLOAD_LIMIT", { changes_max: CHANGES });
  }
}

const partsOf = ({ kind, bytes }: UploadFile) =>
  kind === "cover" ? 1 : Math.ceil(bytes / UPLOAD_PART_BYTES);

/** One row for each file, in their order. Gives the id of the first, which names the whole start. */
export async function reserve(c: PoolClient, drama: string, files: UploadFile[]): Promise<string> {
  await checkTarget(
    c,
    drama,
    files.flatMap((file) => file.episode_id ?? []),
  );
  await lockChannel(c);
  await checkQuota(c, files.length);
  await checkChanges(c, files);
  const rows = files.map((file) => ({ ...file, parts: partsOf(file) }));
  const { rows: made } = await c.query<{ id: string }>(
    `with f as materialized (
       select uuidv7() as id, x.* from (
         select * from rows from (jsonb_to_recordset($2::jsonb)
           as (kind text, episode_id uuid, type text, bytes bigint, why text, note text, parts int)) with ordinality order by ordinality) x)
     insert into app.media_assets
       (id, start_id, owner_id, drama_id, episode_id, kind, content_type, bytes, why, note, checksums, object_key)
     select id, first_value(id) over (order by id), app.me(), $1::uuid, episode_id, kind, type, bytes, why, note,
       array_fill(null::text, array[parts]), 'm/' || $1 || '/' || id
     from f order by id returning id`,
    [drama, JSON.stringify(rows)],
  );
  return made[0]?.id ?? "";
}

/** Why a closed upload takes nothing more. */
export function closed({ state, reason }: Upload): Refusal {
  const over = state === "expired" && reason !== "CANCELLED";
  return new Refusal(over ? "UPLOAD_EXPIRED" : "UPLOAD_CLOSED");
}

async function stillOpen(c: PoolClient, id: string): Promise<Upload> {
  const found = await readUpload(c, id);
  if (!found) throw new Refusal("NOT_FOUND");
  if (found.state !== "uploading") throw closed(found);
  return found;
}
/**
 * Notes the checksums of the parts that are about to be sent, and lets four uploads of a creator travel at once. An address
 * for a cover works after the finish too, so no second picture is let in while the address of the first one lives. A late
 * question keeps the upload open for an hour, once: only a part that arrives moves the end again.
 */
export async function depart(c: PoolClient, id: string, parts: UploadPart[]): Promise<Upload> {
  const found = await stillOpen(c, id);
  if (parts.some(({ number }) => number > found.checksums.length)) {
    throw new Refusal("VALIDATION_FAILED", { issues: [{ path: "parts", code: "too_big" }] });
  }
  await lockChannel(c);
  const others = await c.query(
    `select from app.media_assets
     where ${OWN} and ${OPEN} and granted_at > now() - interval '15 minutes' and id <> $1`,
    [id],
  );
  if ((others.rowCount ?? 0) >= TRAVELLING) {
    throw new Refusal("UPLOAD_LIMIT", { travelling_max: TRAVELLING });
  }
  const noted = await c.query(
    `update app.media_assets set granted_at = now(),
       expires_at = case when granted_at is null or granted_at + interval '1 hour' < expires_at
         then greatest(expires_at, now() + interval '1 hour') else expires_at end,
       checksums = (
       select array_agg(coalesce(n.checksum, o.checksum) order by o.number)
       from unnest(checksums) with ordinality o (checksum, number)
       left join jsonb_to_recordset($2::jsonb) as n (number int, checksum text) using (number))
     where ${MINE} and ${OPEN} and (kind <> 'cover' or granted_at is null or granted_at <= now() - interval '15 minutes'
       or checksums[1] = $2::jsonb -> 0 ->> 'checksum')`,
    [id, JSON.stringify(parts)],
  );
  const upload = await stillOpen(c, id);
  if (noted.rowCount === 0) throw new Refusal("MOVE_REFUSED");
  return upload;
}

/** Writes down the store's own id for this upload. The first one wins; undefined when the upload has ended. */
export async function keepStoreId(
  c: PoolClient,
  id: string,
  storeId: string,
): Promise<string | undefined> {
  const { rows } = await c.query<{ upload_id: string }>(
    `update app.media_assets set upload_id = coalesce(upload_id, $2)
     where ${MINE} and ${OPEN} returning upload_id`,
    [id, storeId],
  );
  return rows[0]?.upload_id;
}

/** Marks that the store is about to join the parts. False when the upload is no longer open. */
export async function joining(c: PoolClient, id: string): Promise<boolean> {
  const { rowCount } = await c.query(
    `update app.media_assets set joining_at = now() where ${MINE} and ${OPEN}`,
    [id],
  );
  return rowCount === 1;
}

/** An unfinished upload lives 7 days from its last part. */
export async function prolong(c: PoolClient, id: string, last: Date): Promise<Date | undefined> {
  const { rows } = await c.query<{ expires_at: Date }>(
    `update app.media_assets set expires_at = greatest(expires_at, least(now(), $2::timestamptz) + interval '7 days')
     where ${MINE} and ${OPEN} returning expires_at`,
    [id, last],
  );
  return rows[0]?.expires_at;
}

/**
 * From uploading to queued with its one job, unless the place it was for is gone. A second caller moves nothing. The row
 * then names the checksums that were found at the store, also when another file was named while it was joined.
 */
export async function queue(c: PoolClient, upload: Upload): Promise<void> {
  await checkTarget(c, upload.drama_id, upload.episode_id === null ? [] : [upload.episode_id]);
  await lockChannel(c);
  await c.query(
    `with moved as (update app.media_assets set state = 'queued', checksums = $2, updated_at = now()
       where ${MINE} and state = 'uploading' returning id, generation)
     insert into app.media_jobs (asset_id, generation) select id, generation from moved`,
    [upload.id, upload.checksums],
  );
}

export async function cancelled(c: PoolClient, id: string): Promise<void> {
  await c.query(
    `update app.media_assets set state = 'expired', reason = 'CANCELLED', updated_at = now()
     where ${MINE} and state = 'uploading'`,
    [id],
  );
}
