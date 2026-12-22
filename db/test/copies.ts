// Uploads for the tests of the matcher: files of an account, compared as the media worker compares them.
import { randomUUID } from "node:crypto";
import { match } from "../../apps/worker/dist/src/safety/match.js";
import { type Print, printOf } from "../../apps/worker/dist/src/safety/print.js";
import { stills } from "./clips.ts";
import type { Lab } from "./safety-kit.ts";
import { shift } from "./safety-worker.ts";

export { folder } from "./clips.ts";
type Outbox = Parameters<typeof match>[0];
/** The print of a film drawn by code. The same seed is the same video. */
export const printed = (seed: number, seconds = 40): Print => printOf(stills(seed, seconds));
export interface Upload {
  owner: string;
  drama: string;
  episode: string;
  media: string;
}
const FILE = `with e as (
    insert into app.episodes (drama_id, owner_id, number)
      select d.id, d.owner_id, coalesce((select max(number) from app.episodes where drama_id = d.id), 0) + 1 from app.dramas d where d.id = $1
      returning id, drama_id, owner_id, number),
  m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256)
    select owner_id, drama_id, id, 'episode', 1, '{x}', 'm/' || id, 'processing', $2 from e returning id, episode_id)
  select m.id as media, m.episode_id as episode, e.owner_id as owner, e.number from m join e on e.id = m.episode_id`;
/** One more episode of a drama, whose file is on its way through the media worker. */
export async function upload(db: Lab, drama: string): Promise<Upload> {
  const sha = randomUUID().replaceAll("-", "").repeat(2);
  const [row] = await db.admin(FILE, [drama, sha]);
  return {
    owner: String(row?.owner),
    drama,
    episode: String(row?.episode),
    media: String(row?.media),
  };
}
export type Compared = Awaited<ReturnType<typeof match>>;
/** Uploads one file and compares it, as the media worker does before the file may become ready. */
export async function compared(
  db: Lab,
  { drama, print }: { drama: string; print: Print },
  outbox: Outbox = shift(db).outbox,
): Promise<Upload & Compared> {
  const file = await upload(db, drama);
  const [row] = await db.admin("select sha256 from app.media_assets where id = $1", [file.media]);
  const about = { mediaId: file.media, sha256: String(row?.sha256), prints: [print] } as const;
  return { ...file, ...(await match(outbox, about)) };
}
/** Is the episode held? Nobody can release a held one. */
export async function isHeld(db: Lab, episode: string): Promise<boolean> {
  const [row] = await db.admin("select held from app.episodes where id = $1", [episode]);
  return row?.held === true;
}
