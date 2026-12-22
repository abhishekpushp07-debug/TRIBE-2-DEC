// The rounds of the list outside the database. A store that is away stops nothing else: the lines wait, and the log says so.
import type { Outbox } from "./tx";
import type { Log } from ".";
import { type Shelf, sendOutside, takeUrgent } from "./outside";

export type { Shelf } from "./outside";

export async function outsideRound(
  outbox: Outbox,
  { log, shelf }: { log: Log; shelf: Shelf | undefined },
): Promise<void> {
  if (shelf === undefined) return;
  try {
    await sendOutside(outbox, shelf);
    await takeUrgent(outbox, shelf); // at once: the worker writes the edge's list from the table, and would drop the order
  } catch (e) {
    log("outside_waits", { error: e instanceof Error ? e.message : "error" });
  }
}
