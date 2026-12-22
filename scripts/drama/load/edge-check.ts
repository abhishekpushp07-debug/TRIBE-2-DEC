// VD-304.09: our check at the edge on one core, the very bytes that go to the supplier: how many files a second, and how long each
// takes. It asks nobody: its block list stands beside it in memory, with as many lines as it ever holds (VD-304.04).
//   node scripts/drama/load/edge-check.ts [seconds]
import { randomBytes, randomUUID } from "node:crypto";
import { subscribe } from "node:diagnostics_channel";
import { openEdge } from "../../../apps/api/dist/src/drama/playback/edge.js";
import { targetOf } from "../edge-client.ts";
import { askedOf, packed, running } from "../edge-rules.ts";
import { print, round } from "../load-site.ts";
import { edgeEnv } from "./pass-site.ts";

const { EDGE_SIGNING_KEY = "" } = await edgeEnv();
const sign = openEdge({
  EDGE_SUPPLIER: "cloudfront",
  EDGE_BASE_URL: "http://127.0.0.1",
  EDGE_KEY_ID: "K2LOADTEST",
  EDGE_SIGNING_KEY,
});
if (!sign) throw new Error("no edge");

const LINES = 140_000;
const seconds = Number(process.argv[2] ?? "60");
const hex = (bytes: number) => randomBytes(bytes).toString("hex");

const list = new Set(Array.from({ length: LINES }, () => `pass:${hex(8)}`));
const until = Math.floor(Date.now() / 1000) + 24 * 3600;
/** Half of them with a pass, half with the shared address of a free episode; no two alike. */
const asks = Array.from({ length: 5_000 }, (_, i) => {
  const [drama, pack] = [randomUUID(), hex(16)];
  const pass = i % 2 === 0;
  const signed = pass ? sign(`p/${drama}/`, until, hex(8)) : sign(`p/${drama}/${pack}/`, until);
  const file = `${pass ? `${pack}/` : ""}360/${String(i % 100).padStart(3, "0")}.m4s`;
  return askedOf({ method: "GET", url: targetOf(signed, file), headers: {} });
});
const said: string[] = [];
const exists = (name: string) => Promise.resolve(list.has(name));
const check = running(await packed(), { exists }, (line) => said.push(line));

let calls = 0;
subscribe("net.client.socket", () => calls++); // the database's driver and fetch both open one
let [checks, passed] = [0, 0];
const [start, used] = [performance.now(), process.cpuUsage()];
while (performance.now() - start < seconds * 1000)
  for (const asked of asks) {
    checks++;
    if ((await check(asked)) === null) passed++;
  }
const wall = (performance.now() - start) / 1000;
const { user, system } = process.cpuUsage(used);
if (passed !== checks || said.length > 0)
  throw new Error(`${checks - passed} honest files refused`);
const each = (user + system) / checks;
/** Files a second of one million viewers, six seconds of video each (plan 07). */
const FULL_SIZE = 167_000;
print("VD-304.09", {
  checks,
  a_second: round(checks / wall),
  us_each: round(each, 2),
  calls_to_api_or_database: calls,
  cores_at_full_size: round((FULL_SIZE * each) / 1e6, 2),
});
