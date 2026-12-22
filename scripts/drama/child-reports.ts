// VD-715.09. Many reports about children in a short time, signed out, and a probe on each target until the edge refuses it. The
// test runs it on the local edge; the load run (VD-903) runs it while its viewers watch.
import { randomUUID } from "node:crypto";

export interface Target {
  /** The drama that is reported. */
  id: string;
  /** Where one of its free episodes lies, and what goes behind the "?" of its files. */
  base: string;
  query: string;
}
export interface Told {
  receipts: string[];
  /** For each target, the milliseconds from its report to the first refusal. */
  waits: number[];
}
const LONGEST = 90_000;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function plays({ base, query }: Target): Promise<boolean> {
  const answer = await fetch(`${base}master.m3u8?${query}`);
  await answer.arrayBuffer();
  return answer.ok;
}
async function report(api: string, id: string, i: number): Promise<string> {
  const answer = await fetch(`${api}/api/v1/public/reports`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
      // Each from another home: one address hides ten things in an hour, more of it wait for a person.
      "x-forwarded-for": `10.7.${i >> 8}.${i & 255}`,
    },
    body: JSON.stringify({ kind: "drama", id, category: "child_safety" }),
  });
  const said: unknown = await answer.json();
  const receipt = said instanceof Object && "receipt" in said ? said.receipt : null;
  if (answer.status !== 201 || typeof receipt !== "string")
    throw new Error(`a report was answered with ${answer.status}`);
  return receipt;
}
async function one(
  api: string,
  target: Target,
  i: number,
): Promise<{ receipt: string; wait: number }> {
  if (!(await plays(target))) throw new Error("a target was closed before its report");
  const from = performance.now();
  const receipt = await report(api, target.id, i);
  while (await plays(target)) {
    if (performance.now() - from > LONGEST) throw new Error("a target still plays");
    await pause(250);
  }
  return { receipt, wait: performance.now() - from };
}

/** One report for each target, spread evenly over these seconds. The API must trust one proxy (TRUST_PROXY_HOPS). */
export async function storm(
  api: string,
  targets: readonly Target[],
  seconds: number,
): Promise<Told> {
  const told = await Promise.all(
    targets.map(async (target, i) => {
      await pause((i * seconds * 1000) / targets.length);
      return one(api, target, i);
    }),
  );
  return { receipts: told.map((t) => t.receipt), waits: told.map((t) => t.wait) };
}
