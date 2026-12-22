import type { Pool, PoolClient } from "pg";
import { fingerprint } from "./fingerprint.ts";

type Actor = Readonly<{ actorId: string; sessionEpoch: number }>;
type AtEnd = (sql: string) => void;
interface Session {
  readonly actor: Actor;
  readonly pool: Pool;
  readonly withActor: <R>(
    pool: Pool,
    actor: Actor,
    fn: (c: PoolClient, atEnd: AtEnd) => Promise<R>,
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

/**
 * Sent with the commit: an id of the database, a number and a checked reference stand in it. When the effect has lost its own
 * receipt this fails, because the words are no number, and nothing is kept.
 */
const finish = (id: string, status: number, ref: Reference) => `with done as (
    update app.idempotency_keys set status='done',response_status=${status},response_ref='${JSON.stringify(ref)}'
    where id='${id}' and status='pending' returning 1)
  select case when count(*)=0 then ('lost receipt '||count(*))::integer end from done`;
const isDone = (status: number) => status >= 200 && status <= 299;

function refuse(status: number, code: string) {
  return { status, body: { code }, replayed: false };
}

async function present<T>(
  c: PoolClient,
  { status, response_status: outcome, response_ref: ref }: Stored,
  { render }: Action<T>,
) {
  if (status === "pending") return { status: 202, body: { pending: true }, replayed: false };
  if (status !== "done" || outcome === null) throw new Error("Incomplete receipt");
  if (!isDone(outcome)) throw new Error("Invalid receipt outcome");
  return { status: outcome, body: await render(c, reference(ref)), replayed: true };
}

type Own = Readonly<{ id: string; atEnd: AtEnd }>;
async function complete<T>(c: PoolClient, { id, atEnd }: Own, action: Action<T>) {
  const { status, ref } = await action.effect(c);
  if (!isDone(status)) throw new Error("Invalid receipt outcome");
  const kept = reference(ref);
  const body = await action.render(c, kept);
  atEnd(finish(id, status, kept));
  return { status, body, replayed: false };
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
  return withActor(pool, actor, async (c, atEnd) => {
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
    if (own) return complete(c, { ...own, atEnd }, action);
    if (!existing) return missing(c, actor);
    if (existing.request_hash !== digest) return refuse(409, "IDEMPOTENCY_CONFLICT");
    return present(c, existing, action);
  });
}
