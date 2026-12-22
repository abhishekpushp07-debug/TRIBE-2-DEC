// What the tests of the passes share: one look at the edge, and an episode that comes out.
import assert from "node:assert/strict";
import { get } from "./edge-lab.ts";
import { type Json, rowsOf } from "./drama-lab.ts";
import type { Place } from "./pass-phone.ts";

/** How the edge answers for one file of an episode. */
export const played = async (
  place: Place | null | undefined,
  file = "master.m3u8",
): Promise<number> => {
  assert.ok(place, "the phone has an address");
  return (await get(place.signed, place.path + file)).status;
};
/** A waiting episode comes out. */
export const release = (drama: Json, number: number): Promise<Json> =>
  rowsOf(
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number = $2",
    [drama.id, number],
  );
