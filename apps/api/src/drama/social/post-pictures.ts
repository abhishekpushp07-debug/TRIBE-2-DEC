// VD-523: the pictures of a post. The phone makes their ids and sends the bytes through the upload doors; here they get their
// rows with the post, and an address each. Nobody else sees the post before the judge has passed every one of them (0150).
import type { PoolClient } from "pg";
import type { PostPicture } from "@tribe/validators";
import { coverPlay, type Play } from "../playback/play";

/** A picture as the database holds it. */
export interface Stored {
  id: string;
  state: string;
  reason: string | null;
  package: string | null;
  width: number | null;
  height: number | null;
  sizes: number[] | null;
}
/** All pictures of the post `p` in their order. */
export const PICTURES = `(select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'reason', m.reason, 'package', m.package,
      'state', case when m.state = 'uploading' and m.expires_at <= now() then 'expired' else m.state end,
      'width', m.width, 'height', m.height, 'sizes', m.manifest -> 'sizes') order by x.place), '[]')
    from unnest(p.pictures) with ordinality x (id, place) join app.media_assets m on m.id = x.id)`;

export interface Picture {
  width: number | null;
  height: number | null;
  /** The widths there are: each is "<width>.jpg" under the address. */
  sizes: number[] | null;
  play: Play | null;
}
/** What everybody reads of it. */
export const picture = (
  post: string,
  { width, height, sizes, package: pack }: Stored,
): Picture => ({
  width,
  height,
  sizes,
  play: pack === null ? null : coverPlay(post, pack, null),
});
/** What its creator reads: how far it is, and why it waits. */
export const ownPicture = (
  post: string,
  one: Stored,
): Picture & Pick<Stored, "id" | "state" | "reason"> => ({
  id: one.id,
  state: one.state,
  reason: one.reason,
  ...picture(post, one),
});

const ADD = `insert into app.media_assets (id, owner_id, post_id, kind, content_type, bytes, checksums, object_key)
  select f.id, $2, $1::uuid, 'cover', f.type, f.bytes, array[null::text], 'm/' || $1 || '/' || f.id
    from jsonb_to_recordset($3::jsonb) as f (id uuid, type text, bytes bigint) on conflict (id) do nothing`;
const OWN = "select count(*)::int as n from app.media_assets where post_id = $1 and id = any ($2)";
interface Home {
  post: string;
  owner: string;
}
/** A row for each picture that has none yet. An id that belongs to anything else is refused with the whole post. */
export async function keepPictures(
  c: PoolClient,
  { post, owner }: Home,
  pictures: readonly PostPicture[],
): Promise<void> {
  if (pictures.length === 0) return;
  await c.query(ADD, [post, owner, JSON.stringify(pictures)]);
  const { rows } = await c.query<{ n: number }>(OWN, [post, pictures.map(({ id }) => id)]);
  if (rows[0]?.n !== pictures.length)
    throw Object.assign(new Error("not a picture of this post"), { code: "42501" });
}
