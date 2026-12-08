// P005 D (REQ-1403): concurrency tests must prove they overlapped. `barrier(n)` releases n callers together;
// `assertOverlap` fails the test when the recorded intervals never ran at the same time (so the run proved nothing).
export function barrier(n: number): { arrive(): Promise<void> } {
  let arrived = 0; let release!: () => void; const gate = new Promise<void>((r) => { release = r; });
  return { arrive: () => { if (++arrived >= n) release(); return gate; } };
}
export function assertOverlap(intervals: { start: number; end: number }[]): void {
  if (intervals.length < 2) throw new Error("no overlap: fewer than two intervals");
  const latestStart = Math.max(...intervals.map((i) => i.start)), earliestEnd = Math.min(...intervals.map((i) => i.end));
  if (!(latestStart < earliestEnd)) throw new Error(`no overlap: the last start (${latestStart}) is not before the first end (${earliestEnd})`);
}
