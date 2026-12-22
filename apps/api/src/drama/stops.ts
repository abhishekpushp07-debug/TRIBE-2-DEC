// VD-424.05 (plan 07): what was stopped by hand while the database is away. The line stands in the list by which the video edge
// refuses files (edge/blocked.json, 0024). Every process reads that list too, so a card leaves together with its files.
import type { Store } from "@tribe/store";
import { systemClock } from "@tribe/policy";
import { log } from "../log";

const LIST = "edge/blocked.json";
const EVERY_MS = 3_000;
const LINE = /^drama:(?<id>[0-9a-f-]{36})$/u;

/** The dramas of the lines that still run. */
export function dramasIn(text: string | null, now: number): Set<string> {
  const lines: unknown = JSON.parse(text ?? "{}");
  const running = Object.entries(lines ?? {}).filter(([, until]) => Number(until) * 1000 > now);
  return new Set(running.flatMap(([name]) => LINE.exec(name)?.groups?.id ?? []));
}

const OWN = ["id", "drama_id"];
/**
 * An answer as text, without the cards of these dramas and without a way on to one. "null" when it is about one of them
 * itself. What stands inside is looked at first, so a card is null before its list is.
 */
export const without = (text: string, stopped: ReadonlySet<string>): string =>
  JSON.stringify(
    JSON.parse(text, (name, value: unknown) => {
      if (Array.isArray(value)) {
        const all: readonly unknown[] = value;
        return all.filter((one) => one !== null);
      }
      if (typeof value === "string")
        return stopped.has(value) && !OWN.includes(name) ? null : value;
      if (!(value instanceof Object)) return value;
      return OWN.some((own) => stopped.has(String(Reflect.get(value, own)))) ? null : value;
    }),
  );

const usual = { now: () => systemClock.now().getTime(), say: log };
/** One look at the list. When it cannot be read, what was stopped before stays stopped. */
export function listener(
  store: Pick<Store, "text">,
  tell: (stopped: ReadonlySet<string>) => void,
  { now, say }: typeof usual = usual,
): () => Promise<void> {
  return async () => {
    try {
      tell(dramasIn(await store.text(LIST), now()));
    } catch (error) {
      say("stops_unheard", { error: error instanceof Error ? error.message : "error" });
    }
  };
}
/** Looks at once and then every three seconds, and never keeps the process alive. */
export function listen(...given: Parameters<typeof listener>): void {
  const look = listener(...given);
  void look();
  setInterval(() => void look(), EVERY_MS).unref();
}
