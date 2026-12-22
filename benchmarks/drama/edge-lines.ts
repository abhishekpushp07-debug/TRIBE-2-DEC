// VD-319.10: what the edge's lines cost the worker that reads them at the rate of one million viewers, and what they cost at the
// supplier.
//   node benchmarks/drama/edge-lines.ts [looks]
// The worker must be built. The log stands in a process of its own, so only the reader's processor time is counted.
import { spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { once } from "node:events";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { type Lines, openLines } from "../../apps/worker/dist/src/edge/lines.js";
import { counter } from "../../apps/worker/dist/src/edge/shared.js";
import { print, round } from "../../scripts/drama/load-site.ts";
import { EVENT_BYTES, startLog } from "../../scripts/drama/lines-double.ts";

/** Episodes that one million viewers start in a second. */
const RATE = 11_100;
const MINUTE = 60_000;
const START = Date.UTC(2026, 11, 22, 14);
/** Read on 22 December 2026: the price list of CloudWatch for us-east-1, custom logs of the standard class, a GB. */
const DOLLARS = 0.5;

/** One minute of lines: a million viewers with a pass each, and every one of them starts an episode every 90 seconds. */
async function serve(): Promise<void> {
  let at = START;
  const log = await startLog(process.env, { time: () => at });
  const passes = randomBytes(8 * 1_000_000);
  const count = (RATE * MINUTE) / 1000;
  for (let i = 0; i < count; i++) {
    at = START + Math.floor((i * MINUTE) / count); // the supplier counts whole ms
    const first = 8 * randomInt(1_000_000);
    const pass = passes.subarray(first, first + 8).toString("hex");
    log.write(`pass ${pass} ${randomBytes(7).toString("hex").slice(1)}`);
  }
  console.log("ready");
}

const SETTINGS = {
  EDGE_LINES_GROUP: "/aws/cloudfront/function/edge-check",
  EDGE_PURGE_KEY_ID: "an-id-for-the-measurement",
  EDGE_PURGE_SECRET: "a-secret-for-the-measurement",
  EDGE_PURGE_TARGET: "",
  EDGE_PURGE_URL: "",
  EDGE_SUPPLIER: "cloudfront",
  EDGE_BASE_URL: "",
};
async function look(lines: Lines): Promise<void> {
  const { take } = counter(START);
  const count = { lines: 0 };
  const before = process.cpuUsage();
  const from = performance.now();
  await lines.read(START, START + MINUTE, (line) => {
    count.lines++;
    take(line);
  });
  const { user, system } = process.cpuUsage(before);
  print("VD-319.10 reader", {
    lines: count.lines,
    lines_a_second_of_the_minute: count.lines / 60,
    processor_us_a_line: round((user + system) / count.lines, 2),
    percent_of_one_core: round((user + system) / 1e6 / 0.6, 1),
    seconds_by_the_clock: round((performance.now() - from) / 1000, 1),
    memory_mb: round(process.memoryUsage().rss / 1e6),
  });
}
async function measure(looks: number): Promise<void> {
  const env = { ...SETTINGS, EDGE_LINES_URL: `http://127.0.0.1:${await freePort()}/` };
  const child = spawn(process.execPath, [import.meta.filename, "log"], {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await once(child.stdout, "data");
    const lines = openLines(env);
    if (!lines) throw new Error("no log");
    for (let n = 0; n < looks; n++) await look(lines);
  } finally {
    child.kill();
  }
}

/** The supplier writes a line before and after ours, each with the 56 letters of the request in front. */
function price(): void {
  const request = 56;
  const texts = [
    " START DistributionID: E3E5D42GADAXZZ",
    ` pass ${"0".repeat(16)} ${"0".repeat(13)}`,
    " END",
  ];
  const bytes = texts.reduce((sum, text) => sum + request + text.length + EVENT_BYTES, 0);
  print("VD-319.10 price", {
    bytes_a_line: bytes,
    dollars_a_million_lines: round((bytes * 1e6 * DOLLARS) / 2 ** 30, 3),
    dollars_an_hour_at_the_full_rate: round((bytes * RATE * 3600 * DOLLARS) / 2 ** 30, 2),
  });
  console.log(
    "the flat plans of 22 December 2026 take 1, 10, 125 and 500 to 6,000 million requests a month, blocked ones not counted; " +
      "lines of a function are not named among the costs that they cover",
  );
}

if (process.argv[2] === "log") await serve();
else {
  await measure(Number(process.argv[2] ?? 3));
  price();
}
