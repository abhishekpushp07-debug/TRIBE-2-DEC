// Viewers that play released episodes all the time, through the double of a supplier in front of a folder of real packages. For a
// test that changes the files under them. They ask as guests, and play what they are told.
import { after } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import pg from "pg";
import { openEdge } from "../../apps/api/dist/src/drama/playback/edge.js";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { startEdge } from "../../scripts/drama/edge-double.ts";
import { urls } from "../testdb.mjs";

export interface Seat {
  drama: string;
  episode: string | null;
}
export interface House {
  /** The package a guest is told for an episode. */
  told: (seat: Seat) => Promise<string>;
  /** Seats `count` viewers, who play from the playlist to the last segment and begin again. What comes back ends it. */
  open: (seats: readonly Seat[], count: number) => () => Promise<Evening>;
}
/** Whole plays, and every answer that was not the file. */
export interface Evening {
  plays: number;
  stops: string[];
}
const TOLD = `select m.package from app.episodes e join app.media_assets m on m.id = e.media_id and m.state = 'ready' where e.id = $1`;

/** One play from the playlist to the last segment; `stops` takes each answer that was not the file. */
async function play(base: string, stops: string[]): Promise<void> {
  const file = async (path: string) => {
    const r = await fetch(base + path);
    const text = await r.text();
    if (r.status !== 200) stops.push(`${r.status} ${path} of ${base}`);
    await pause(1000);
    return text;
  };
  await file("master.m3u8");
  const list = await file("360/index.m3u8");
  for (const [segment] of list.matchAll(/^\d+\.m4s$/gmu)) await file(`360/${segment}`);
}

export async function house(folder: string, database: string): Promise<House> {
  const base = `http://127.0.0.1:${await freePort()}`;
  const key = "a-zone-key-for-tests";
  const env = { EDGE_SUPPLIER: "bunny", EDGE_BASE_URL: base, EDGE_SIGNING_KEY: key } as const;
  const sign = openEdge(env);
  const edge = await startEdge(env, folder);
  const guest = new pg.Pool({ connectionString: urls(database).app_user, max: 4 });
  guest.on("error", () => null); // a test may drop the database before it closes this
  after(async () => {
    await edge.close();
    await guest.end();
  });
  const told = async ({ episode }: Seat) =>
    String((await guest.query<{ package: string }>(TOLD, [episode])).rows[0]?.package);

  const watch = async (seat: Seat, evening: Evening) => {
    const at = `p/${seat.drama}/${await told(seat)}/`;
    await play(sign?.(at, Math.floor(Date.now() / 1000) + 3600).base ?? "", evening.stops);
    evening.plays++;
  };
  return {
    told,
    open: (seats, count) => {
      const evening: Evening = { plays: 0, stops: [] };
      const lights = { on: true };
      const viewers = Array.from({ length: count }, async (_, i) => {
        await pause(i * 40);
        const seat = seats[i % seats.length];
        while (lights.on && seat) await watch(seat, evening);
      });
      return async () => {
        lights.on = false;
        await Promise.all(viewers);
        return evening;
      };
    },
  };
}
