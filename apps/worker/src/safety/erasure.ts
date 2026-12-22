// VD-719. After 14 days every table and the files are erased, each as a task of its own: a killed worker, a dead store or one
// broken table delays that task alone, and the request closes only when all are done.
import type { Clock } from "@tribe/policy";
import type { Outbox } from "./tx";
import type { Log } from ".";
import { type Remove, removeFiles, type Sealed } from "./sealed";

const BUDGET_MS = 20_000;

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
/** Files beside questions to our staff: those of this account, and those of others in its questions. */
const TICKET_FILES = `select f.id, f.sent_key, f.clean_key from app.ticket_files f join app.tickets t on t.id = f.ticket_id
   where $1 in (f.account_id, t.account_id) order by f.id limit 100`;
interface TicketFile {
  id: string;
  sent_key: string | null;
  clean_key: string | null;
}
async function eraseTicketFiles(outbox: Outbox, account: string, remove?: Remove): Promise<void> {
  const next = async (): Promise<TicketFile[]> =>
    (await outbox.tx("safety.erase", (c) => c.query<TicketFile>(TICKET_FILES, [account]))).rows;
  for (let files = await next(); files.length > 0; files = await next()) {
    if (remove === undefined) throw new Error("no store is configured");
    const keys = files.flatMap((f) => [f.sent_key, f.clean_key]).filter((key) => key !== null);
    for (const key of keys) await remove(key);
    const gone = [files.map(({ id }) => id)];
    await outbox.tx("safety.erase", (c) =>
      c.query("delete from app.ticket_files where id = any ($1)", gone),
    );
  }
}
/** What must leave the store before the rows of a table go. A question takes its files' rows along, so both tables ask for them. */
const FIRST = new Map([
  ["media_assets", eraseFiles],
  ["tickets", eraseTicketFiles],
  ["ticket_files", eraseTicketFiles],
]);
/** The tasks whose files are gone, or that have none. A store that is away holds back its own tasks only. */
async function ready(outbox: Outbox, tasks: Task[], { log, remove }: Tools): Promise<string[]> {
  const ids: string[] = [];
  for (const { id, relation, account_id } of tasks)
    try {
      await FIRST.get(relation)?.(outbox, account_id, remove);
      ids.push(id);
    } catch (e) {
      const error = e instanceof Error ? e.message : "error";
      log("erase_task_failed", { task: id, relation, error });
    }
  return ids;
}
interface Failed {
  task: string;
  relation: string;
  problem: string;
}
const OPEN = "select * from app.erase_open($1, $2)";
async function runTasks(outbox: Outbox, clock: Clock, tools: Tools): Promise<void> {
  const until = performance.now() + BUDGET_MS;
  const tried: string[] = [];
  while (performance.now() < until) {
    const { rows: tasks } = await outbox.tx("safety.erase", (c) =>
      c.query<Task>(OPEN, [clock.now(), tried]),
    );
    if (tasks.length === 0) return;
    const ids = await ready(outbox, tasks, tools);
    const { rows: failed } = await outbox.tx("safety.erase", (c) =>
      c.query<Failed>("select * from app.erase_run($1)", [ids]),
    );
    for (const { task, relation, problem } of failed)
      tools.log("erase_task_failed", { task, relation, error: problem });
    const waiting = tasks.map((t) => t.id).filter((id) => !ids.includes(id));
    tried.push(...waiting, ...failed.map((f) => f.task));
  }
}
/** Runs every minute for at most a third of it, so that hides and alerts never wait for a day with many leavers. */
export async function eraseAccounts(outbox: Outbox, clock: Clock, tools: Tools): Promise<void> {
  const now = [clock.now()];
  await outbox.tx("safety.erase", (c) => c.query("select app.erase_begin($1)", now));
  await runTasks(outbox, clock, tools);
  const { rows } = await outbox.tx("safety.erase", (c) =>
    c.query<{ late: string | null; waits: string | null }>(
      "select * from app.erase_finish($1)",
      now,
    ),
  );
  for (const { late, waits } of rows)
    if (late === null) tools.log("erase_waits_for_hold", { deletion: waits });
    else tools.log("erase_late", { relation: late });
}
