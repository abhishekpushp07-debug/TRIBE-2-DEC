import type { Pool, PoolClient } from "pg";
import { isVerified, verifyEvent, type Source, type VerifiedEvent } from "./webhook.ts";

interface Session {
  readonly pool: Pool;
  readonly withoutActor: <T>(pool: Pool, action: (client: PoolClient) => Promise<T>) => Promise<T>;
}
type Facts = Readonly<
  Pick<VerifiedEvent, "channel" | "merchant" | "eventId" | "digest" | "kind" | "ref">
>;
interface Endpoint {
  readonly source: Source;
  readonly project: (client: PoolClient, event: Facts) => Promise<void>;
}
interface Wire {
  readonly bytes: Uint8Array;
  readonly signature: string;
}
interface Delivery {
  readonly receipt: string;
  readonly event: Facts;
  readonly project: Endpoint["project"];
}
interface Pending {
  receipt: string;
  event_id: string;
  digest: string;
  kind: string;
  ref: string;
}
interface Recorded {
  decision: string;
  receipt: string | null;
}
type Outcome = "accepted" | "duplicate" | "review";
type Reply =
  | { status: 200; result: Outcome }
  | { status: 400; result: "invalid" }
  | { status: 503; result: "retry" };
type Projection = "applied" | "pending";

async function project(c: PoolClient, job: Delivery): Promise<Projection> {
  const { receipt, event } = job;
  await c.query("savepoint event_projection");
  try {
    await job.project(c, event);
    const applied = await c.query<{ done: boolean }>(
      "select app.finish_delivery($1,$2,$3) as done",
      [receipt, event.channel, event.merchant],
    );
    if (applied.rows[0]?.done !== true) throw new Error("Unconfirmed event projection");
  } catch {
    // Discard every local effect of this attempt, including a failed SQL statement.
    // The earlier evidence or recovery claim remains inside the outer transaction.
    await c.query("rollback to savepoint event_projection");
    await c.query("release savepoint event_projection");
    return "pending";
  }
  await c.query("release savepoint event_projection");
  return "applied";
}

async function record(
  c: PoolClient,
  event: VerifiedEvent,
  apply: Endpoint["project"],
): Promise<Outcome> {
  const written = await c.query<Recorded>("select * from app.record_delivery($1,$2,$3,$4,$5,$6)", [
    event.channel,
    event.merchant,
    event.eventId,
    event.digest,
    event.kind,
    event.ref,
  ]);
  const row = written.rows[0];
  if (row?.decision === "duplicate" || row?.decision === "review") return row.decision;
  if (row?.decision !== "accepted" || row.receipt === null)
    throw new Error("Missing provider evidence");
  await project(c, { receipt: row.receipt, event, project: apply });
  return "accepted";
}

/** A trusted supplier adapter authenticates bytes before any pool or application work. */
export async function receive(session: Session, endpoint: Endpoint, wire: Wire): Promise<Reply> {
  const { source, project: apply } = endpoint;
  const event = verifyEvent(source, wire.bytes, wire.signature);
  if (!isVerified(event)) return { status: 400, result: "invalid" };
  try {
    const result = await session.withoutActor(session.pool, (c) => record(c, event, apply));
    return { status: 200, result };
  } catch {
    return { status: 503, result: "retry" };
  }
}

/** One local attempt. The API loop chooses the registered supplier and cadence. */
export async function recover(
  session: Session,
  endpoint: Endpoint,
): Promise<Projection | "empty" | "retry"> {
  const { source, project: apply } = endpoint;
  const { channel, merchant } = source;
  try {
    return await session.withoutActor(session.pool, async (c) => {
      const claim = await c.query<Pending>("select * from app.pending_delivery($1,$2)", [
        channel,
        merchant,
      ]);
      const item = claim.rows[0];
      if (!item) return "empty";
      const { receipt, event_id: eventId, digest, kind, ref } = item;
      const event = Object.freeze({ channel, merchant, eventId, digest, kind, ref });
      return project(c, { receipt, event, project: apply });
    });
  } catch {
    return "retry";
  }
}
