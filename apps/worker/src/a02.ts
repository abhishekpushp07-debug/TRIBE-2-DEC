// P007 P (REQ-1618), VD-122: the account outbox consumers. Each re-reads the current row before acting (a stale event is skipped)
// and writes one audit effect keyed by the event's deterministic op key, so a second delivery has no effect.
import type { PoolClient } from "pg";
import { unsealAny } from "@tribe/policy";
import type { Handler, Job } from "./outbox";
import type { Message, Sender } from "./sms/api";

const note = (action: string, subject: (j: Job) => string | null, detail: Record<string, unknown>) => async (c: PoolClient, job: Job): Promise<void> => {
  await c.query(`insert into app.audit_log (actor_kind, actor_ref, action, subject, detail) values ('worker', 'a02-consumer', $1, $2, $3)
    on conflict (action, (detail ->> 'op_key')) where detail ? 'op_key' do nothing`, [action, subject(job), JSON.stringify({ op_key: job.op_key, ...detail })]);
};
const audit = (action: string, subject: (j: Job) => string | null, why: string) => note(action, subject, { why });
const exists = (sql: string, id: (j: Job) => string | null) => async (c: PoolClient, job: Job) => (await c.query(sql, [id(job)])).rowCount === 1;
const ACTIVE = "select 1 from app.accounts where id = $1 and status = 'active'";

export function a02Handlers(sender: Sender, pepper: string): Record<string, Handler> {
  // The supplier's own words may repeat the number, and an outbox error is kept: only the fact goes on.
  const send = (message: Message, signal?: AbortSignal) => sender.send(message, signal).then(() => true, () => { throw new Error("SMS_FAILED"); });
  // A worker that died may have handed the message over: before a second attempt every supplier is asked for its id.
  const reconcile = sender.has && (async (j: Job, signal?: AbortSignal) => (await sender.has?.(j.op_key, signal)) || null);
  const wipe = (c: PoolClient, j: Job) => c.query("update app.outbox_events set payload = '{}' where id = $1", [j.id]);
  return {
    "code.send": {
      reread: exists("select 1 from app.otp_challenges where id = $1 and state = 'sent' and expires_at > now()", (j) => j.subject_id),
      reconcile,
      remote: (j, signal) => send({ id: j.op_key, kind: "code", ...JSON.parse(unsealAny(pepper, "sms", String(j.payload.sealed))) as { to: string; code: string } }, signal),
      apply: async (c, j) => {
        await audit("code.sent", (x) => x.subject_id, "SIGN_IN_CODE")(c, j);
        await wipe(c, j);
      },
      // Skipped or given up, the number and the code still go. With more than one attempt the supplier may have sent it.
      dropped: async (c, j, why) => {
        await note("code.dropped", (x) => x.subject_id, { why, attempts: j.attempts })(c, j);
        await wipe(c, j);
      },
    },
    // To the number that was given up: its owner may be the one who did not ask for it.
    "number.changed": {
      reread: exists(ACTIVE, (j) => j.subject_id),
      reconcile,
      remote: (j, signal) => send({ id: j.op_key, kind: "number_changed", to: unsealAny(pepper, "phone", String(j.payload.sealed)) }, signal),
      apply: async (c, j) => { await audit("number.changed", (x) => x.subject_id, "NUMBER_CHANGED")(c, j); await wipe(c, j); },
      dropped: async (c, j, why) => { if (why !== "dead") await wipe(c, j); },  // a dead one keeps the number: a replay still sends it
    },
    "pin.changed": { reread: exists(ACTIVE, (j) => j.subject_id), apply: audit("pin.changed", (j) => j.subject_id, "PIN_CHANGED") },
    "account.created": { reread: exists(ACTIVE, (j) => j.subject_id), apply: audit("account.created", (j) => j.subject_id, "SIGN_UP") },
    "session.revoked": { reread: exists(ACTIVE, (j) => j.actor_id), apply: audit("session.revoked", (j) => j.actor_id, "SIGN_OUT_ALL_DEVICES") },
    "recovery.opened": { reread: exists("select 1 from app.recovery_requests where id = $1 and state in ('open', 'proof_needed')", (j) => j.subject_id),
      apply: audit("recovery.opened", (j) => j.subject_id, "FIND_MY_WORK") },
  };
}
