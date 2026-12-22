// What the pass drivers share: people with a live session, an API process with a video edge, and calls that keep to the clock.
import { generateKeyPairSync } from "node:crypto";
import { Agent, request } from "node:http";
import pg from "pg";
import { issueAccess } from "../../../apps/api/dist/src/access/api.js";
import { type Api, freePort, startApi } from "../../../apps/api/dist/test/harness.js";

const TOKENS = "a-key-of-the-load-tools-for-access-00";
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
/** The settings of a video edge on this machine: RSA, the signature that costs the API the most. */
export const edgeEnv = async (): Promise<Record<`EDGE_${string}`, string>> => ({
  EDGE_SUPPLIER: "cloudfront",
  EDGE_BASE_URL: `http://127.0.0.1:${await freePort()}`,
  EDGE_KEY_ID: "K2LOADTEST",
  EDGE_SIGNING_KEY: privateKey,
});
const closers: (() => Promise<unknown>)[] = [];
/** What a run has opened is closed at its end, the last thing first. */
export const atEnd = (close: () => Promise<unknown>): void => {
  closers.unshift(close);
};
/** Runs a driver with the numbers of its command line. Whatever happens, no process and no database stays behind. */
export async function drive(run: (given: number[]) => Promise<void>): Promise<void> {
  try {
    await run(process.argv.slice(2).map(Number));
  } finally {
    for (const close of closers) await close();
  }
}

/** One API process. All phones here share one address, and only the entry for tests lets its limit be changed. */
export async function openApi(env: Record<string, string>): Promise<Api> {
  const api = await startApi({
    ...env,
    ACCESS_TOKEN_KEYS: TOKENS,
    API_ENABLE_TEST_PROBE: "1",
    RATE_LIMIT_PER_MIN: "10000000",
    RATE_LIMIT_IP_PER_MIN: "10000000",
    LOG_SAMPLE: "100",
  });
  atEnd(() => api.stop());
  return api;
}

export interface Person {
  account: string;
  session: string;
}
/** Accounts with a session of an hour. `link` is the API's own login. */
export async function people(link: string, count: number): Promise<Person[]> {
  const api = new pg.Client({ connectionString: link });
  await api.connect();
  const { rows } = await api.query<Person>(
    `select s.account_id as account, s.session_id as session from generate_series(1, $1::int) n
     cross join lateral app.sign_in('https://issuer.test', 'load-' || n, null, sha256(convert_to('load-' || n, 'UTF8')), false, 3600) s`,
    [count],
  );
  await api.end();
  return rows;
}
/** The access token such a phone holds now; it is good for ten minutes, so a long run asks again. */
export function tokenOf({ account, session }: Person): string {
  const now = new Date();
  const about = { accountId: account, sessionId: session, generation: 1, shared: false };
  const sessionEnds = new Date(now.getTime() + 3_600_000);
  return issueAccess([TOKENS], about, { now, sessionEnds }).accessToken;
}

export interface Answer {
  status: number;
  text: string;
}
export type Send = (
  line: string,
  more?: { headers?: Record<string, string>; body?: string },
) => Promise<Answer>;
/** The connections of a run. They are opened before it starts: a storm of new ones would measure the operating system. */
export const LINES = 300;
/** Calls such as "POST /path" over connections that stay open. One that fails has the status 0. */
export function sender(base: string): Send {
  const agent = new Agent({ keepAlive: true, maxSockets: LINES, maxFreeSockets: LINES });
  return (line, { headers = {}, body = "" } = {}) =>
    new Promise((ok) => {
      const [method, path = ""] = line.split(" ");
      const sent = { ...headers, "content-length": Buffer.byteLength(body) };
      const out = request(base + path, { method, agent, headers: sent });
      out.on("error", (error) => {
        ok({ status: 0, text: error.message });
      });
      out.on("response", (r) => {
        let text = "";
        r.on("data", (part: Buffer) => (text += part.toString()));
        r.on("end", () => {
          ok({ status: r.statusCode ?? 0, text });
        });
      });
      out.end(body);
    });
}

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/**
 * Starts every call at its own moment, whether or not the ones before it are back, and gives how long each took from that moment:
 * whoever comes in a slow second waits all of it. `due` is the moment of call `i` in ms, and rises.
 */
export async function byClock(
  count: number,
  due: (i: number) => number,
  call: (i: number) => Promise<void>,
): Promise<number[]> {
  const from = performance.now();
  const took: number[] = [];
  const open = new Set<Promise<void>>();
  const start = async (i: number) => {
    await call(i);
    took.push(performance.now() - from - due(i));
  };
  for (let i = 0; i < count; i++) {
    const early = from + due(i) - performance.now();
    if (early > 0) await wait(early);
    const one = start(i).finally(() => open.delete(one));
    open.add(one);
  }
  await Promise.all(open);
  return took;
}
/** The time that `part` of the calls stayed under, in ms. */
export const share = (took: readonly number[], part: number): number =>
  took.toSorted((a, b) => a - b)[Math.floor(took.length * part)] ?? 0;
