// A phone that sends watch records, and a look at what was stored.
import { randomInt } from "node:crypto";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";
import {
  type Ask,
  ask,
  boot,
  type Json,
  KEY,
  newAccount,
  newDrama,
  read,
  type Row,
  rowsOf,
  uuid,
} from "./drama-lab.ts";

export const api = await boot();
export const creator = await newAccount();
export const drama: Json = await newDrama(creator.id, { released: 6 });
/** The id of an episode by its number. */
export const ep = (number: number): string => String(drama.episodes[number - 1].id);

const desk = ticketDesk(KEY);
export const seconds = (): number => Math.floor(Date.now() / 1000);
export const ticket = (viewer = uuid(), more: object = {}): string =>
  desk.make({
    viewer,
    member: false,
    grown: false,
    paused: false,
    beacons: 8000,
    expires: seconds() + 3600,
    ...more,
  });
export const beacon = (more: object = {}): Row => ({
  id: uuid(),
  episode: ep(1),
  play: randomInt(2 ** 47),
  at: Date.now(),
  watched: 5000,
  played: 5000,
  from: 0,
  to: 5000,
  start: 300,
  stall: 0,
  quality: 540,
  source: "feed",
  first: "feed",
  outcome: "playing",
  ...more,
});
interface Sending {
  at?: typeof api;
  headers?: Record<string, string>;
  /** Everything else goes into the call itself. */
  [field: string]: unknown;
}
export const send = (
  text: string,
  beacons: unknown,
  { at = api, headers = {}, ...more }: Sending = {},
): Promise<Response> => {
  const said = { app: "1.4.0", net: "4g", phone: "mid", supplier: "cloudfront" };
  return ask(at, "POST /api/v1/viewer/beacons", {
    ticket: text,
    headers,
    body: { sent: Date.now(), ...said, beacons, ...more },
  });
};
/** "GET history" as whoever `more` says. */
export const call = (line: string, more: Ask = {}): Promise<Response> =>
  ask(api, line.replace(" ", " /api/v1/viewer/"), more);

/** The episode numbers in the history of a ticket. */
export const list = async (text: string): Promise<number[]> =>
  (await read(await call("GET history", { ticket: text }))).items
    .map((x: Row) => Number(x.number))
    .sort();

export const events = (viewer: string): Promise<Json> =>
  rowsOf("select * from app.watch_events where viewer_id = $1 order by at", [viewer]);
export const state = (viewer: string): Promise<Json> =>
  rowsOf("select position_ms, finished from app.watch_state where viewer_id = $1", [viewer]);
