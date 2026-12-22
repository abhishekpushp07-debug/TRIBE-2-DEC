import type { Pool, PoolClient } from "pg";
import { fingerprint } from "./fingerprint.ts";

export { receive, recover } from "./intake.ts";

type Actor = Readonly<{ actorId: string; sessionEpoch: number }>;
interface Session {
  readonly actor: Actor;
  readonly pool: Pool;
  readonly withActor: <R>(
    pool: Pool,
    actor: Actor,
    fn: (c: PoolClient) => Promise<R>,
  ) => Promise<R>;
}
export interface Response<T> {
  status: number;
  body: T | { code: string } | { pending: boolean };
  replayed: boolean;
}

export type Request = Readonly<{
  operation: string;
  key: string | undefined;
  body: unknown;
}>;

type Reference = Readonly<{ id?: string }>;
export interface Action<T> {
  effect: (client: PoolClient) => Promise<{ status: number; ref: Reference }>;
  render: (client: PoolClient, ref: Reference) => Promise<T>;
}
interface Stored {
  request_hash: string;
  status: string;
  response_status: number | null;
  response_ref: unknown;
}

const scope = "actor_id=$1 and operation=$2 and key=$3";
const claim = `insert into app.idempotency_keys(actor_id,operation,key,request_hash,expires_at)
  select actor_id,$2,$3,$4,now()+interval '24 hours'
  from app.session_epochs where actor_id=$1 and epoch=$5
  on conflict (actor_id,operation,key) do nothing returning id`;
const finish = `update app.idempotency_keys
  set status='done',response_status=$2,response_ref=$3
  where id=$1 and status='pending'
  returning request_hash,status,response_status,response_ref`;
const read = `select request_hash,status,response_status,response_ref from app.idempotency_keys
  where ${scope} and expires_at>now()`;
const expired = `delete from app.idempotency_keys where ${scope} and expires_at<=now()`;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;

function validId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}
function reference(raw: unknown): Reference {
  // Prior receipts predate the write constraint. Never expose arbitrary saved JSON.
  if (raw !== null && typeof raw === "object" && !Array.isArray(raw)) {
    const keys = Object.keys(raw);
    if (keys.length === 0) return {};
    if (keys.length === 1 && "id" in raw && validId(raw.id)) return { id: raw.id };
  }
  throw new Error("Invalid receipt reference");
}

function refuse(status: number, code: string) {
  return { status, body: { code }, replayed: false };
}

async function present<T>(
  c: PoolClient,
  result: Stored,
  view: { action: Action<T>; replayed: boolean },
) {
  const { action, replayed } = view;
  if (result.status === "pending") return { status: 202, body: { pending: true }, replayed: false };
  const status = result.response_status;
  if (result.status !== "done" || status === null) throw new Error("Incomplete receipt");
  if (status < 200 || status > 299) {
    throw new Error("Invalid receipt outcome");
  }
  const body = await action.render(c, reference(result.response_ref));
  return { status, body, replayed };
}

async function complete<T>(c: PoolClient, id: string, action: Action<T>) {
  const { status, ref } = await action.effect(c);
  const outcome = await c.query<Stored>(finish, [id, status, JSON.stringify(ref)]);
  const row = outcome.rows[0];
  if (!row) throw new Error("Lost command receipt");
  return present(c, row, { action, replayed: false });
}

async function missing(c: PoolClient, actor: Actor) {
  const live = await c.query("select 1 from app.session_epochs where actor_id=$1 and epoch=$2", [
    actor.actorId,
    actor.sessionEpoch,
  ]);
  return live.rowCount === 1 ? refuse(503, "RETRY_COMMAND") : refuse(401, "SESSION_REQUIRED");
}

/** Signed-in local writes only. The caller validates the body and authorizes each callback. */
export async function runLocal<T>(
  session: Session,
  request: Request,
  action: Action<T>,
): Promise<Response<T>> {
  const { pool, actor, withActor } = session;
  const { operation, key } = request;
  if (key === undefined || key === "") return refuse(400, "IDEMPOTENCY_KEY_REQUIRED");
  if (typeof key !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/u.test(key))
    return refuse(400, "IDEMPOTENCY_KEY_INVALID");
  const digest = fingerprint(request.body === undefined ? {} : request.body);
  const values = [actor.actorId, operation, key];
  return withActor(pool, actor, async (c) => {
    const claimed = async () =>
      (await c.query<{ id: string }>(claim, [...values, digest, actor.sessionEpoch])).rows[0];
    // READ COMMITTED takes a fresh snapshot after waiting for a competing insert.
    const stored = async () => (await c.query<Stored>(read, values)).rows[0];
    let own = await claimed();
    let existing = own ? undefined : await stored();
    if (!own && !existing) {
      // Rare: the key is taken by an expired receipt, or the session has ended.
      await c.query(expired, values);
      own = await claimed();
      existing = own ? undefined : await stored();
    }
    if (own) return complete(c, own.id, action);
    if (!existing) return missing(c, actor);
    if (existing.request_hash !== digest) return refuse(409, "IDEMPOTENCY_CONFLICT");
    return present(c, existing, { action, replayed: true });
  });
}
