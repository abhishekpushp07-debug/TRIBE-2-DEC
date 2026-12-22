// Phones that send watch records, for the load runs and for the tests that need many at once: every call is made as text before it
// is sent, and goes over connections that stay open, as those of the edge do.
import { randomInt, randomUUID } from "node:crypto";
import { Agent, request } from "node:http";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";

/** One call as text, the ticket it goes with, and the ids of its records. */
export interface Call {
  ticket: string;
  body: string;
  ids: readonly string[];
}
export interface Answer {
  status: number;
  /** Seconds to wait before the next try, as the server says it; 0 when it says nothing. */
  wait: number;
  /** From sending the first byte to reading the last. */
  ms: number;
}
export interface Line {
  send: (call: Call) => Promise<Answer>;
  close: () => void;
}
/** Up to `most` connections to one API. A call that breaks off rejects. */
export function line(url: string, most: number): Line {
  const agent = new Agent({ keepAlive: true, maxSockets: most, maxFreeSockets: most });
  const send = ({ ticket, body }: Call) =>
    new Promise<Answer>((ok, fail) => {
      const from = performance.now();
      const headers = {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
        "x-viewer-ticket": ticket,
      };
      const out = request(`${url}/api/v1/viewer/beacons`, { method: "POST", agent, headers });
      out.on("error", fail);
      out.on("response", (r) => {
        r.resume();
        r.on("error", fail);
        r.on("end", () => {
          const wait = Number(r.headers["retry-after"] ?? 0);
          ok({ status: r.statusCode ?? 0, wait, ms: performance.now() - from });
        });
      });
      out.end(body);
    });
  return {
    send,
    close: () => {
      agent.destroy();
    },
  };
}

export interface Crowd {
  viewer: () => string;
  episode: () => string;
}
/** Makes calls of phones that watch, each record a play of its own. `first` numbers the plays: no two records share a number. */
export function phones(
  key: string,
  { viewer, episode }: Crowd,
): (records: number, first?: number) => Call {
  const desk = ticketDesk(key);
  const record = (play: number) => ({
    id: randomUUID(),
    episode: episode(),
    play,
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
  const head = { app: "1.4.0", net: "4g", phone: "mid", supplier: "cloudfront" };
  return (records, first = randomInt(2 ** 47)) => {
    const expires = Math.floor(Date.now() / 1000) + 3600;
    const about = { viewer: viewer(), member: false, grown: false, beacons: 8000, expires };
    const beacons = Array.from({ length: records }, (_, i) => record(first + i));
    return {
      ticket: desk.make(about),
      body: JSON.stringify({ sent: Date.now(), ...head, beacons }),
      ids: beacons.map((b) => b.id),
    };
  };
}

/** The value that `part` of all values do not pass: 0.99 for p99. */
export const part = (values: readonly number[], of: number): number =>
  values.toSorted((a, b) => a - b)[Math.ceil(values.length * of) - 1] ?? 0;
