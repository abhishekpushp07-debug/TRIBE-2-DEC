// What a phone does with the answer to its pass call, and what the tests of the passes share.
import assert from "node:assert/strict";
import { createDecipheriv } from "node:crypto";
import { get, type Signed } from "./edge-lab.ts";
import { type Json, rowsOf } from "./drama-lab.ts";

/** Where an episode plays: the pass that opens it, and its folder under that pass's base. */
export interface Place {
  signed: Signed;
  path: string;
}
/** The episodes of a pass answer, by number. */
export const places = (answer: Json): Map<number, Place> =>
  new Map(
    answer.episodes.map((e: Json) => [e.number, { signed: answer.passes[e.pass], path: e.path }]),
  );
/** The numbers a pass answer opens, in their order. */
export const numbersOf = (answer: Json): number[] => [...places(answer).keys()];

/**
 * A card of the shared list under the pass of a whole drama, as the phone lays the one over the other: the folder stands in the
 * card, sealed, and the pass has the key. Null: this pass does not open it, so the card keeps its lock.
 */
export function laid(answer: Json, card: Json): Place | null {
  const { folder_key: key } = answer;
  if (typeof key !== "string" || typeof card.sealed !== "string") return null;
  const aes = createDecipheriv("aes-128-ecb", Buffer.from(key, "base64url"), null);
  aes.setAutoPadding(false);
  const folder = Buffer.concat([aes.update(card.sealed, "base64url"), aes.final()]);
  return { signed: answer.passes[0], path: `${folder.toString("hex")}/` };
}
/** How the edge answers for one file of an episode. */
export const played = async (
  place: Place | null | undefined,
  file = "master.m3u8",
): Promise<number> => {
  assert.ok(place, "the phone has an address");
  return (await get(place.signed, place.path + file)).status;
};
/** CloudFront's signed text as it stands in the address and in clear, or null: Bunny signs what the address shows. */
export function policyOf({ query }: Signed): { coded: string; text: string } | null {
  const coded = /(?<=Policy=)[^&]+/u.exec(query)?.[0];
  if (coded === undefined) return null;
  const plain = coded.replaceAll("-", "+").replaceAll("_", "=").replaceAll("~", "/");
  return { coded, text: Buffer.from(plain, "base64").toString() };
}
/** A waiting episode comes out. */
export const release = (drama: Json, number: number): Promise<Json> =>
  rowsOf(
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number = $2",
    [drama.id, number],
  );
