// VD-319: one pass that plays at fifty addresses is closed. Once a minute the edge's new lines are read and the addresses of each
// pass counted. They come as a hash that is another one every day; they stay in this memory, four hours at most, and never leave it.
// Every worker counts for itself: closing twice closes once, and a worker that dies takes nothing with it.
import type { Clock } from "@tribe/policy";
import { each } from "@tribe/store";
import type { Keeper } from "../watch/days";
import { codeOf } from "../outbox";
import { asWorker } from "../watch/tx";
import type { Lines } from "./lines";

const MINUTE = 60_000;
/** A phone on the move has five or six in an evening. */
const LIMIT = 50;
/** So long after it was written a line may arrive and still be counted. */
const LATE = 90_000;
/** How far back it looks at its start and after a time without the log: who still plays then writes new lines. */
const BACK = 5 * MINUTE;
const HALF = 2 * 3_600_000;
/** About 100 MB for each half. A turn that comes sooner only shortens the time over which addresses are counted. */
const MOST = 1_000_000;
/** The number of a pass, 16 letters, and an address, 13. */
const LINE = /pass [0-9a-f]{16} [0-9a-f]{13}$/u;

/** The addresses of each pass, or that it is closed. Numbers, because a piece of text would keep its whole line alive. */
type Seen = Map<number, readonly number[] | "closed">;
const numberOf = (hex: string) => Number.parseInt(hex.slice(0, 13), 16);

interface Counter {
  take: (line: string) => void;
  /** The passes over the limit that are not closed yet, with their addresses. */
  over: Map<string, number>;
  closed: (pass: string) => void;
  turn: (now: number) => void;
}
export function counter(start: number): Counter {
  let young: Seen = new Map();
  let old: Seen = new Map();
  let turned = start;
  const over = new Map<string, number>();
  return {
    over,
    take: (line) => {
      const text = line.trimEnd();
      if (!LINE.test(text)) return;
      const [pass, place] = [text.slice(-30, -14), numberOf(text.slice(-13))];
      const key = numberOf(pass);
      const [now, before] = [young.get(key) ?? [], old.get(key) ?? []];
      if (now === "closed" || before === "closed" || now.includes(place)) return;
      const places = now.concat(place);
      young.set(key, places);
      const addresses = new Set([...places, ...before]).size;
      if (addresses >= LIMIT) over.set(pass, addresses);
    },
    closed: (pass) => {
      over.delete(pass);
      young.set(numberOf(pass), "closed");
    },
    turn: (now) => {
      if (now - turned < HALF && young.size < MOST) return;
      old = young;
      young = new Map();
      turned = now;
    },
  };
}

type Finder = Keeper & { clock: Clock; lines: Lines };
/** One look: the lines since the last good one, then every pass over the limit is closed. What fails is tried again by the next. */
export function finder({ pool, worker, log, clock, lines }: Finder): () => Promise<boolean> {
  const { take, over, closed, turn } = counter(clock.now().getTime());
  let from = 0;
  let kept = false;
  const close = async ([pass, addresses]: [string, number]) => {
    try {
      const sql = "select app.close_pass($1, $2) as closed";
      const { rows } = await asWorker(pool, worker, (c) =>
        c.query<{ closed: boolean }>(sql, [pass, addresses]),
      );
      closed(pass);
      if (rows[0]?.closed === true) log("pass_closed", { addresses });
    } catch (error) {
      log("pass_close_error", { code: codeOf(error) });
    }
  };
  return async () => {
    if (!kept) await lines.keepOneDay();
    kept = true;
    const to = clock.now().getTime() - LATE;
    turn(to);
    await lines.read(Math.max(from, to - BACK), to, take);
    from = to;
    await each([...over], close, 2);
    return false;
  };
}

type Every = (name: string, ms: number, step: () => Promise<boolean>) => void;
/** Without a log to read nobody looks for shared passes. */
export function sharedPasses(
  every: Every,
  { lines, ...parts }: Omit<Finder, "lines"> & { lines: Lines | null },
): void {
  if (lines) every("shared_passes", MINUTE, finder({ ...parts, lines }));
}
