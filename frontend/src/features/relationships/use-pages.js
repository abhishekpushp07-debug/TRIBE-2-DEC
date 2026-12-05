// The cursor list behind Blocked accounts and Muted accounts (the web stand-in for mobile's useInfiniteQuery): the
// first page on open, "Show more" appends the next signed cursor, Retry reloads from the start. Scoped to the account,
// so another account's list never shows.
import { useEffect, useRef, useState } from "react";

const START = { pages: [], next: null, status: "loading", more: false };

export function usePages(load, field, account) {
  const [s, setS] = useState(START);
  const [tick, setTick] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    if (!account) return undefined;
    setS(START);
    void load(null).then((r) => alive.current && setS(r.ok ? { ...START, pages: [r.data[field]], next: r.data.next_cursor, status: "ok" } : { ...START, status: "error" }));
    return () => { alive.current = false; };
  }, [load, field, account, tick]);
  async function more() {
    if (!s.next || s.more) return;
    setS((p) => ({ ...p, more: true }));
    const r = await load(s.next);
    if (!alive.current) return;
    setS((p) => (r.ok ? { ...p, pages: [...p.pages, r.data[field]], next: r.data.next_cursor, more: false } : { ...p, status: "error", more: false }));
  }
  return { ...s, more, fetchingMore: s.more, retry: () => setTick((n) => n + 1) };
}
