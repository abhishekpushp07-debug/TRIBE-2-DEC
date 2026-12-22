// VD-321.08: the locked downloads of one account lie on at most three phones. The fourth is told which they are and may take the
// place of one, in the same call: from then on that phone's downloads are over, at the edge and at its next contact.
import type { Request } from "express";
import type { PoolClient } from "pg";
import { Refused } from "../../problem";
import { isId } from "../shared";
import { Refusal } from "../watch/answer";

const PHONES = 3;
interface Phone {
  id: string;
  device: string | null;
}

/** Null: this call is not for a download. Else the phone whose place it takes, or "" for none. */
export function downloadOf({ download, instead = "" }: Request["query"]): string | null {
  if (download !== "1") return null;
  if (instead !== "" && !isId(instead)) throw new Refusal("VALIDATION_FAILED");
  return instead;
}

/** After the pass is noted: a refusal here takes the note back, and the freed place too. */
export async function placeForDownloads(
  c: PoolClient,
  { session, instead }: { session: string | null; instead: string },
): Promise<void> {
  if (instead !== "" && instead !== session) await c.query("select app.free_phone($1)", [instead]);
  const { rows } = await c.query<Phone>("select id, device from app.download_phones()");
  if (rows.length > PHONES)
    throw new Refused("DOWNLOAD_PHONES", { phones: rows.filter(({ id }) => id !== session) });
}
