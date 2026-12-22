// A worker fixture needs a genuine epoch, which only the account service can create.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import type { Pool } from "pg";

export async function fixtureAccount(user: Pool, worker: Pool): Promise<string> {
  const { rows } = await user.query<{ account_id: string }>(
    "select account_id from app.sign_in('https://issuer.test',$1,null,$2,false,3600)",
    [randomUUID(), randomBytes(32)],
  );
  const [account] = rows;
  assert.ok(account);
  const actor = account.account_id;

  // Exclude only this sign-in's setup event from the worker's measured job count.
  const c = await worker.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('try.worker_id','fixture-account',true)");
    const retired = await c.query(
      `update app.outbox_events set state = 'done'
       where topic = 'account.created' and subject_id = $1
         and op_key = $2 and state = 'queued'`,
      [actor, `account.created:${actor}`],
    );
    assert.equal(retired.rowCount, 1, "one queued creation event for the fixture account");
    await c.query("commit");
  } catch (error) {
    await c.query("rollback");
    throw error;
  } finally {
    c.release();
  }
  return actor;
}
