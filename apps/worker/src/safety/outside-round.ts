// The rounds of the list outside the database. A store that is away stops nothing else: the lines wait, and the log says so.
import type { Outbox } from "../outbox";
import type { Log } from ".";
import { type Shelf, sendOutside, takeUrgent } from "./outside";

export type { Shelf } from "./outside";

export async function outsideRound(
  outbox: Outbox,
  { log, shelf, size }: { log: Log; shelf: Shelf | undefined; size: string },
): Promise<void> {
  if (shelf === undefined) return;
  try {
    await sendOutside(outbox, shelf);
    if (size !== "short") await takeUrgent(outbox, shelf);
  } catch (e) {
    log("outside_waits", { error: e instanceof Error ? e.message : "error" });
  }
}
