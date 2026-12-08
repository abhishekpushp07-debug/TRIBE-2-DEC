// P006 I/M (REQ-1508, REQ-1510): the current account and its generation. Every async callback captures a tag and is
// dropped when stale. Switching or signing out runs: cancel in-flight work → clear the old account's partitions →
// revalidate → render. Sign-in does not exist yet (P007); fixture accounts stand in.
import type { KV, Partition, Tag } from "./partition";
export type Session = ReturnType<typeof createSession>;
export function createSession(o: { storage: KV; partitions?: Partition<object>[]; onStep?: (s: string) => void; revalidate?: (t: Tag | null) => Promise<void>; onRender?: (t: Tag | null) => void }) {
  let cur: Tag | null = null; let gen = 0; let ctl = new AbortController();
  const step = (s: string) => o.onStep?.(s);
  async function change(next: string | null) {
    const prev = cur;
    step("cancel"); ctl.abort(); ctl = new AbortController();
    step("clear"); if (prev) for (const p of o.partitions ?? []) await p.clearAccount(prev.account);
    cur = next === null ? null : Object.freeze({ account: next, generation: ++gen });
    step("revalidate"); await o.revalidate?.(cur);
    step("render"); o.onRender?.(cur);
  }
  return {
    current: (): Tag | null => cur,
    tag(): Tag { if (!cur) throw new Error("no account yet"); return cur; },
    isCurrent: (t: Tag) => cur !== null && t.account === cur.account && t.generation === cur.generation,
    /** Wrap a callback so it runs only while its (account, generation) is still current. */
    guard<A extends unknown[]>(t: Tag, fn: (...a: A) => void) { return (...a: A) => { if (cur && t.account === cur.account && t.generation === cur.generation) fn(...a); }; },
    signal: () => ctl.signal,
    switchTo: (account: string) => change(account),
    signOut: () => change(null),
  };
}
