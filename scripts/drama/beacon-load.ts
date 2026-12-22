// The honest rate of watch calls through one API process, with the machine's load beside it.
//   node scripts/drama/beacon-load.ts <seconds> <phones at once> <records a call>
// The API must be built. A phone that reports every 30 seconds sends one record a call; one that was offline sends 20.
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { Agent, request } from "node:http";
import { type Api, startApi } from "../../apps/api/dist/test/harness.js";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";
import { backends, open, print, processor, round, type Site } from "./load-site.ts";

/** One phone's call, already as text, and the ticket it goes with. */
interface Sent {
  ticket: string;
  body: string;
}
type Send = (sent: Sent) => Promise<number>;
function sender(url: string, phones: number): Send {
  const agent = new Agent({ keepAlive: true, maxSockets: phones });
  return ({ ticket, body }) =>
    new Promise((ok, fail) => {
      const headers = {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
        "x-viewer-ticket": ticket,
      };
      const out = request(`${url}/api/v1/viewer/beacons`, { method: "POST", agent, headers });
      out.on("error", fail);
      out.on("response", (r) => {
        r.resume();
        r.on("end", () => {
          ok(r.statusCode ?? 0);
        });
      });
      out.end(body);
    });
}
/** Makes the calls of random viewers, each with a ticket of its own. */
function calls(site: Site, key: string): (records: number) => Sent {
  const desk = ticketDesk(key);
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const record = () => ({
    id: randomUUID(),
    episode: site.episode(),
    play: randomInt(2 ** 47),
    at: Date.now(),
    watched: 30_000,
    played: 30_000,
    from: 0,
    to: randomInt(90_000),
    start: 400,
    stall: 0,
    quality: 540,
    cover: 1,
    source: "feed",
    first: "share",
    outcome: "playing",
  });
  const call = { app: "1.4.0", net: "4g", phone: "mid", supplier: "cloudfront" };
  return (records) => {
    const marks = { member: false, grown: false, paused: false };
    const about = { viewer: site.viewer(), ...marks, beacons: 8000, expires };
    const beacons = Array.from({ length: records }, record);
    return {
      ticket: desk.make(about),
      body: JSON.stringify({ sent: Date.now(), ...call, beacons }),
    };
  };
}

/** Processor seconds of the API and of its database connections since this was made. */
async function meter(site: Site, api: Api): Promise<() => { api: number; base: number }> {
  const own = [api.proc.pid ?? 0];
  const base = await backends(site.admin, "app_user");
  const [first, start] = [processor(own), processor(base)];
  return () => ({ api: processor(own) - first, base: processor(base) - start });
}

/** Every phone here comes from one address, and only the entry for tests lets its limit be changed. */
const NO_LIMIT = {
  API_ENABLE_TEST_PROBE: "1",
  RATE_LIMIT_PER_MIN: "10000000",
  RATE_LIMIT_IP_PER_MIN: "10000000",
};
async function run([seconds = 10, phones = 64, records = 20]: number[]): Promise<void> {
  const site = await open();
  const key = randomBytes(32).toString("hex");
  const api = await startApi({
    DATABASE_URL: site.links.app_user,
    VIEWER_TICKET_KEYS: key,
    ...NO_LIMIT,
  });
  const [make, send] = [calls(site, key), sender(api.url, phones)];
  await Promise.all(Array.from({ length: phones }, () => send(make(1))));
  const used = await meter(site, api);
  const waits: number[] = [];
  const count = { good: 0, refused: 0 };
  const from = performance.now();
  const phone = async () => {
    while (performance.now() < from + seconds * 1000) {
      const sent = make(records);
      const start = performance.now();
      count[(await send(sent)) === 200 ? "good" : "refused"]++;
      waits.push(performance.now() - start);
    }
  };
  await Promise.all(Array.from({ length: phones }, phone));
  const took = (performance.now() - from) / 1000;
  const spent = used();
  print("VD-501.14 one API process", {
    phones,
    records_a_call: records,
    calls_per_second: round(count.good / took),
    records_per_second: round((count.good * records) / took),
    refused: count.refused,
    p95_ms: round(waits.toSorted((a, b) => a - b)[Math.floor(waits.length * 0.95)] ?? 0),
    api_processor_us_per_call: round((spent.api * 1e6) / count.good),
    calls_per_second_of_a_whole_processor: round(count.good / spent.api),
    database_processor_us_per_record: round((spent.base * 1e6) / (count.good * records), 1),
  });
  await api.stop();
  await site.close();
}

await run(process.argv.slice(2).map(Number));
