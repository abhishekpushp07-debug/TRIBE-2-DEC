// VD-501.03: calls keep coming while the database stands still. What they are told, what the API holds meanwhile, and what is
// stored afterwards. The suite lets it stand still for some seconds, this program for a minute:
//   node benchmarks/drama/watch-pause.ts [seconds] [records a second] [records a call]
import type { Api } from "../../apps/api/dist/test/harness.js";
import type { Gate } from "../../db/test/outbox-kit.ts";
import { steady } from "./search-rate.ts";
import { type Answer, type Call, line, part } from "./watch-phones.ts";

/** Put into the API's NODE_OPTIONS: it says ten times a second how much memory its objects take. */
export const TELL_HEAP = `--import=data:text/javascript,${encodeURIComponent(
  "setInterval(() => console.log(JSON.stringify({ heap: process.memoryUsage().heapUsed, at: Date.now() })), 100).unref()",
)}`;
const heapOf = (api: Api, from: number, until: number): number => {
  const sizes = api.logs.flatMap((text) => {
    const [, heap, at] = /^\{"heap":(\d+),"at":(\d+)\}$/u.exec(text) ?? [];
    return Number(at) >= from && Number(at) < until ? [Number(heap)] : [];
  });
  return Math.max(...sizes);
};

export interface Stand {
  api: Api;
  gate: Pick<Gate, "hold" | "go">;
  make: (records: number) => Call;
  /** How long the database stands still. */
  seconds: number;
  records_a_second: number;
  records_a_call: number;
}
export interface Seen {
  sent: number;
  /** Rows of calls without an answer at one moment: the API cannot hold more than these. */
  most_rows_held: number;
  /** Calls made while the API already knew that the database is away, and those of them that were not told 503. */
  later: number;
  later_not_503: number;
  later_p99_ms: number;
  later_slowest_ms: number;
  shortest_wait_s: number;
  longest_wait_s: number;
  heap_growth_mb: number;
  /** From the moment the database went on to the first record that was stored again. */
  back_after_ms: number;
}
const WARM = 2_000;
/** A statement is given up after a second. After two everybody can know. */
const KNOWN = 2_000;
/** How long calls go on after the database does. */
const AFTER = 6;

export async function standstill(s: Stand): Promise<{ seen: Seen; acknowledged: string[] }> {
  const { send, close } = line(s.api.url, 5_000);
  const told: (Answer & { at: number; ids: readonly string[] })[] = [];
  const open = { now: 0, most: 0 };
  const one = async () => {
    const call = s.make(s.records_a_call);
    const at = Date.now();
    open.most = Math.max(open.most, ++open.now);
    const answer = await send(call);
    open.now--;
    return told.push({ ...answer, at, ids: call.ids }) > 0;
  };
  const from = Date.now() + WARM;
  const until = from + s.seconds * 1000;
  setTimeout(s.gate.hold, WARM);
  setTimeout(s.gate.go, WARM + s.seconds * 1000);
  const rate = { rate: s.records_a_second / s.records_a_call, open: 5_000 };
  const { calls, broke } = await steady({ ...rate, seconds: WARM / 1000 + s.seconds + AFTER }, one);
  close();
  if (broke !== undefined) throw new Error(`a call broke off: ${broke}`);
  const later = told.filter((a) => a.at > from + KNOWN && a.at < until);
  const [took, waits] = [later.map((a) => a.ms), later.map((a) => a.wait)];
  const good = told.filter((a) => a.status === 200);
  const seen = {
    sent: calls * s.records_a_call,
    most_rows_held: open.most * s.records_a_call,
    later: later.length,
    later_not_503: later.filter((a) => a.status !== 503).length,
    later_p99_ms: Math.round(part(took, 0.99)),
    later_slowest_ms: Math.round(Math.max(...took)),
    shortest_wait_s: Math.min(...waits),
    longest_wait_s: Math.max(...waits),
    heap_growth_mb: Math.round((heapOf(s.api, from, until) - heapOf(s.api, 0, from)) / 1e5) / 10,
    back_after_ms: Math.round(
      Math.min(...good.map((a) => a.at + a.ms).filter((end) => end > until)) - until,
    ),
  };
  return { seen, acknowledged: good.flatMap((a) => a.ids) };
}
