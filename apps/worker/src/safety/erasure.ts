// VD-719. After 14 days every table and the files are erased, each as a task of its own: a killed worker, a dead store or one
// broken table delays that task alone, and the request closes only when all are done.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "../outbox";
import type { Log } from ".";
import { type Remove, removeFiles, type Sealed } from "./sealed";

interface Task {
  id: string;
  relation: string;
  account_id: string;
}
// A removed video stays sealed for its 180 days; eraseSealed() takes it then.
const FILES = `select a.id, a.object_key, a.package, a.drama_id from app.media_assets a
   where a.owner_id = $1 and a.state <> 'expired' and not exists (select from app.restrictions r where r.effect = 'removal' and r.target_id in (a.episode_id, a.drama_id)
     and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) order by a.id limit 100`;

interface Tools {
  log: Log;
  remove?: Remove | undefined;
}
async function eraseFiles(outbox: Outbox, account: string, remove?: Remove): Promise<void> {
  const next = async (): Promise<Sealed[]> =>
    (await outbox.tx("safety.erase", (c) => c.query<Sealed>(FILES, [account]))).rows;
  for (let files = await next(); files.length > 0; files = await next()) {
    if (remove === undefined) throw new Error("no store is configured");
    await removeFiles(outbox, remove, files);
  }
}
async function run(outbox: Outbox, task: Task, { log, remove }: Tools): Promise<void> {
  try {
    if (task.relation === "media_assets") await eraseFiles(outbox, task.account_id, remove);
    await outbox.tx("safety.erase", (c) => c.query("select app.erase_run($1)", [task.id]));
  } catch (error) {
    const why = error instanceof Error ? error.message : "error";
    log("erase_task_failed", { task: task.id, relation: task.relation, error: why });
  }
}
export async function eraseAccounts(outbox: Outbox, clock: Clock, tools: Tools): Promise<void> {
  const now = clock.now();
  const { rows: begun } = await outbox.tx("safety.erase", (c) =>
    c.query<{ waits: string[] }>("select app.erase_begin($1) as waits", [now]),
  );
  for (const deletion of begun.flatMap((r) => r.waits))
    tools.log("erase_waits_for_hold", { deletion });
  const { rows: tasks } = await outbox.tx("safety.erase", (c) =>
    c.query<Task>("select * from app.erase_open($1)", [now]),
  );
  for (const task of tasks) await run(outbox, task, tools);
  const { rows: late } = await outbox.tx("safety.erase", (c) =>
    c.query<{ late: string[] }>("select app.erase_finish($1) as late", [now]),
  );
  for (const relation of late.flatMap((r) => r.late)) tools.log("erase_late", { relation });
}
