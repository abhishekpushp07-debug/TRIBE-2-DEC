// Viewer tickets and guest histories: asking for them and looking behind them.
import type { SeededAccount } from "@tribe/fixtures";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";
import {
  type Ask,
  ask,
  boot,
  type Json,
  KEY,
  newAccount,
  read,
  type Row,
  rowsOf,
} from "./drama-lab.ts";

export const EDGE = {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "https://edge.example",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
export const api = await boot(EDGE);
export const [member, creator] = [await newAccount(), await newAccount()];

export const post = (path: string, more: Ask = {}, at = api): Promise<Response> =>
  ask(at, `POST ${path}`, more);
export const ticketFor = async (more: Ask = {}, at = api): Promise<Json> =>
  read(await post("/api/v1/viewer/ticket", more, at));
export const open = (text: string, keys = KEY): Json => ticketDesk(keys).read(text);
export const merge = async (who: SeededAccount, ticket: string): Promise<Json> =>
  read(await post("/api/v1/viewer/merge", { who, ticket }));

interface Place {
  position: number;
  seq: number;
  finished?: boolean;
}
/** A place kept for a viewer, put there by hand. */
export const row = (
  viewer: string,
  episode: string,
  { position, seq, finished = false }: Place,
): Promise<Json> =>
  rowsOf(
    "insert into app.watch_state (viewer_id, episode_id, position_ms, seq, finished) values ($1, $2, $3, $4, $5)",
    [viewer, episode, position, seq, finished],
  );
/** Every place kept for a viewer: by episode, the position and whether it was finished. */
export async function rows(viewer: string): Promise<Json> {
  const kept = await rowsOf(
    "select episode_id, position_ms, finished from app.watch_state where viewer_id = $1",
    [viewer],
  );
  return Object.fromEntries(kept.map((r: Row) => [r.episode_id, [r.position_ms, r.finished]]));
}
