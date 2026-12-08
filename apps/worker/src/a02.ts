// P007 P (REQ-1618): the A02 outbox consumers. Each re-reads the current row before acting (a stale event is skipped)
// and writes one audit effect keyed by the event's deterministic op key, so a second delivery has no effect.
import type { PoolClient } from "pg";
import type { Handler, Job } from "./outbox";

const audit = (action: string, subject: (j: Job) => string | null, why: string) => async (c: PoolClient, job: Job): Promise<void> => {
  await c.query(`insert into app.audit_log (actor_kind, actor_ref, action, subject, detail) values ('worker', 'a02-consumer', $1, $2, $3)
    on conflict (action, (detail ->> 'op_key')) where detail ? 'op_key' do nothing`, [action, subject(job), JSON.stringify({ op_key: job.op_key, why })]);
};
const exists = (sql: string, id: (j: Job) => string | null) => async (c: PoolClient, job: Job) => (await c.query(sql, [id(job)])).rowCount === 1;
const ACTIVE = "select 1 from app.accounts where id = $1 and status = 'active'";

export function a02Handlers(): Record<string, Handler> {
  return {
    "account.created": { reread: exists(ACTIVE, (j) => j.subject_id), apply: audit("account.created", (j) => j.subject_id, "SIGN_UP") },
    "session.revoked": { reread: exists(ACTIVE, (j) => j.actor_id), apply: audit("session.revoked", (j) => j.actor_id, "SIGN_OUT_ALL_DEVICES") },
    "recovery.opened": { reread: exists("select 1 from app.recovery_requests where id = $1 and state in ('open', 'proof_needed')", (j) => j.subject_id),
      apply: audit("recovery.opened", (j) => j.subject_id, "FIND_MY_WORK") },
  };
}
