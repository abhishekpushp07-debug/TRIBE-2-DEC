// The edge in front of the public answers, as far as a test needs it: one copy for each address, kept for s-maxage, then handed
// out while one new read is on its way, for as long as stale-while-revalidate says. It counts what reaches the API.
import assert from "node:assert/strict";

interface Kept {
  text: string;
  until: number;
  old: number;
}
export interface EdgeCopy {
  read: (path: string) => Promise<string>;
  /** Reads that reached the API. */
  asked: () => number;
}
const seconds = (header: string, name: string): number =>
  1000 * Number(new RegExp(`(?:^|[ ,])${name}=(\\d+)`, "u").exec(header)?.[1] ?? 0);

export function edgeCopy(api: string): EdgeCopy {
  const kept = new Map<string, Kept>();
  const onTheWay = new Map<string, Promise<Kept>>();
  let asked = 0;
  const ask = async (path: string): Promise<Kept> => {
    asked += 1;
    const answer = await fetch(api + path);
    const life = answer.headers.get("cache-control") ?? "";
    const until = performance.now() + seconds(life, "s-maxage");
    const old = until + seconds(life, "stale-while-revalidate");
    const copy = { text: await answer.text(), until, old };
    kept.set(path, copy);
    onTheWay.delete(path);
    return copy;
  };
  const refill = (path: string): Promise<Kept> => {
    const known = onTheWay.get(path) ?? ask(path);
    onTheWay.set(path, known);
    return known;
  };
  const read = async (path: string): Promise<string> => {
    const copy = kept.get(path);
    const now = performance.now();
    if (copy && now < copy.until) return copy.text;
    const fresh = refill(path);
    return copy && now < copy.old ? copy.text : (await fresh).text;
  };
  return { read, asked: () => asked };
}

/** Reads a public answer until it is as wanted: a process of the API may hand out its own copy for 5 s after a change. */
export async function settled<T extends { text: string }>(
  read: () => Promise<T>,
  wanted: (text: string) => boolean,
): Promise<T> {
  const end = performance.now() + 6000;
  for (;;) {
    const answer = await read();
    if (wanted(answer.text)) return answer;
    assert.ok(performance.now() < end, `after 6 s it still reads ${answer.text.slice(0, 2000)}`);
    await new Promise((ok) => setTimeout(ok, 100));
  }
}
