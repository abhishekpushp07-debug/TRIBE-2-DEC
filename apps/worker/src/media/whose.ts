// VD-713.04: the tag that every quality of an AI-made video carries (video.ts) leads from a file found anywhere to its episode.
import { createReadStream } from "node:fs";
import type { Tx } from "./jobs.ts";

const TAG = /tribe:(episode|trailer):([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/u;
const LONGER = 64; // than any tag, so one that lies across two pieces is found too

/** What the file says: a claim, not a proof, because anybody can write these words into a file. */
async function tagOf(file: string): Promise<{ kind: string; id: string } | null> {
  let read = "";
  for await (const piece of createReadStream(file, {
    encoding: "latin1",
    highWaterMark: 1 << 20,
  })) {
    read = read.slice(-LONGER) + String(piece);
    const [, kind, id] = TAG.exec(read) ?? [];
    if (kind !== undefined && id !== undefined) return { kind, id };
  }
  return null;
}

interface Place {
  number: number | null;
  drama: string;
  title: string;
}
const PLACE = `select e.number, d.id as drama, d.title from app.dramas d left join app.episodes e on e.drama_id = d.id and e.id = $1
  where d.id in (select x.drama_id from app.episodes x where x.id = $1 union all select m.drama_id from app.media_assets m where m.id = $1)`;
/** Null: the file has no tag of ours. Without a drama: it was ours and is deleted. */
export async function whose(
  tx: Tx,
  file: string,
): Promise<({ kind: string; id: string } & Partial<Place>) | null> {
  const tag = await tagOf(file);
  if (tag === null) return null;
  const { rows } = await tx((c) => c.query<Place>(PLACE, [tag.id]));
  return { ...tag, ...rows[0] };
}
