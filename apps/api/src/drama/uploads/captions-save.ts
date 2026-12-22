// VD-217.10, VD-217.11. One more version of a track. The drama is locked, so two people who save at once do it one after the
// other: the second is given what the first one wrote, and nothing is lost.
import { isDeepStrictEqual } from "node:util";
import type { PoolClient } from "pg";
import { type CaptionLine, checkCaptions } from "@tribe/validators";
import { Refused } from "../catalogue/reply";
import { openDrama } from "../catalogue/rows";
import { addVersion, lengthOf, type Place, type Version, versionOf } from "./captions-rows";

export interface Change {
  /** The version the caller last read; null begins a track. */
  read: number | null;
  /** The new lines, made from those that stand there now; null takes the track away. */
  make: (
    now: readonly CaptionLine[],
    c: PoolClient,
  ) => CaptionLine[] | null | Promise<CaptionLine[]>;
}
export interface Saved extends Version {
  /** The first version of a track, or the first after it was taken away. */
  begins: boolean;
}

/** What stands before the first version. */
const NEVER: Version = { version: 0, state: "passed", held_lines: [], lines: null };
function refuseStale(read: number | null, { version, lines }: Version): void {
  if (read === null) throw new Refused("TRACK_EXISTS", { version });
  if (read !== version) throw new Refused("REVISION_CHANGED", { version, lines });
}

/** The same change sent twice, as after a lost answer, makes one version and is answered with it twice. */
export async function save(c: PoolClient, place: Place, { read, make }: Change): Promise<Saved> {
  await openDrama(c, place.drama);
  const end = await lengthOf(c, place);
  const newest = (await versionOf(c, place)) ?? NEVER;
  const begins = newest.lines === null;
  if (begins && read !== null) throw new Refused("NOT_FOUND");
  const lines = await make(newest.lines ?? [], c);
  if (isDeepStrictEqual(newest.lines, lines)) return { ...newest, begins };
  if (!begins) refuseStale(read, newest);
  if (lines) checkCaptions(lines, end);
  const made = await addVersion(c, place, { version: newest.version + 1, lines });
  return { ...made, begins };
}
