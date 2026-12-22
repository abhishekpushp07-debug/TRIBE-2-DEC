// VD-202 to VD-205. The upload's row, always read and written as its owner. No network here.
import type { PoolClient } from "pg";
import type { ErrorCode } from "@tribe/policy";
import type { UploadStartInput } from "@tribe/validators";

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

export interface Upload {
  id: string;
  drama_id: string;
  episode_id: string | null;
  kind: UploadStartInput["kind"];
  /** An upload whose time is over reads as expired, also before the sweep has seen it. */
  state: string;
  reason: string | null;
  type: UploadStartInput["type"];
  bytes: number;
  checksums: string[];
  object_key: string;
  upload_id: string | null;
  expires_at: Date;
  step: string | null;
  percent: number | null;
}

const UNFINISHED = 10;
const A_DAY = 200;
// A published drama shows its ready files to everyone, so ownership is asked for by name and not left to row security.
const MINE = "id = $1 and owner_id = (select app.me())";

export async function readUpload(c: PoolClient, id: string): Promise<Upload | null> {
  const { rows } = await c.query<Upload>(
    `select m.id, m.drama_id, m.episode_id, m.kind, m.reason, m.content_type as type, m.bytes::float8 as bytes,
       case when m.state = 'uploading' and m.expires_at <= now() then 'expired' else m.state end as state,
       m.checksums, m.object_key, m.upload_id, m.expires_at, j.step, j.percent
     from (select * from app.media_assets where ${MINE}) m
     left join app.media_jobs j on j.asset_id = m.id and j.generation = m.generation`,
    [id],
  );
  return rows[0] ?? null;
}

async function checkTarget(c: PoolClient, drama: string, episode?: string): Promise<void> {
  const own = "id = $1 and owner_id = (select app.me())";
  const found = await c.query<{ state: string }>(`select state from app.dramas where ${own}`, [
    drama,
  ]);
  const states = [found.rows[0]?.state];
  if (episode !== undefined) {
    const slot = await c.query<{ state: string }>(
      `select state from app.episodes where ${own} and drama_id = $2`,
      [episode, drama],
    );
    states.push(slot.rows[0]?.state);
  }
  if (states.includes(undefined)) throw new Refusal("NOT_FOUND");
  if (states.includes("removed")) throw new Refusal("REMOVED_BY_PLATFORM");
}

/** Counted, never stored: a finished, cancelled or dead upload gives its place back by itself. */
async function checkQuota(c: PoolClient): Promise<void> {
  // Starts of one creator wait for each other here, so two of them never see the same free place.
  const channel = await c.query(
    "select from app.channels where owner_id = (select app.me()) and state = 'active' for no key update",
  );
  if (channel.rowCount === 0) throw new Refusal("FORBIDDEN");
  const { rows } = await c.query<{ unfinished: number; today: number }>(
    `select count(*) filter (where state = 'uploading' and expires_at > now())::int as unfinished,
       count(*) filter (where created_at > now() - interval '1 day')::int as today
     from app.media_assets where owner_id = (select app.me()) and created_at > now() - interval '3 days'`,
  );
  const { unfinished = 0, today = 0 } = rows[0] ?? {};
  if (unfinished >= UNFINISHED) throw new Refusal("UPLOAD_LIMIT", { unfinished_max: UNFINISHED });
  if (today >= A_DAY) throw new Refusal("UPLOAD_LIMIT", { day_max: A_DAY });
}

export async function reserve(
  c: PoolClient,
  drama: string,
  input: UploadStartInput,
): Promise<string> {
  await checkTarget(c, drama, input.episode_id);
  await checkQuota(c);
  const { rows } = await c.query<{ id: string }>(
    `insert into app.media_assets (id, owner_id, drama_id, episode_id, kind, content_type, bytes, checksums, object_key)
     select n.id, app.me(), $1::uuid, $2, $3, $4, $5, $6, 'm/' || $1 || '/' || n.id
     from (select uuidv7() as id) n returning id`,
    [drama, input.episode_id, input.kind, input.type, input.bytes, input.checksums],
  );
  return rows[0]?.id ?? "";
}

/** Writes down the store's own id for this upload. The first one wins; undefined when the upload has ended. */
export async function keepStoreId(
  c: PoolClient,
  id: string,
  storeId: string,
): Promise<string | undefined> {
  const { rows } = await c.query<{ upload_id: string }>(
    `update app.media_assets set upload_id = coalesce(upload_id, $2)
     where ${MINE} and state = 'uploading' returning upload_id`,
    [id, storeId],
  );
  return rows[0]?.upload_id;
}

/** From uploading to queued with its one job. A second caller finds nothing left to move. */
export async function queue(c: PoolClient, id: string): Promise<void> {
  await c.query(
    `with moved as (update app.media_assets set state = 'queued', updated_at = now()
       where ${MINE} and state = 'uploading' returning id, generation)
     insert into app.media_jobs (asset_id, generation) select id, generation from moved`,
    [id],
  );
}

export async function expire(c: PoolClient, id: string): Promise<void> {
  await c.query(
    `update app.media_assets set state = 'expired', updated_at = now()
     where ${MINE} and state = 'uploading'`,
    [id],
  );
}
