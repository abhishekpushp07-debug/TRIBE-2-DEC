// Dramas as everybody sees them, for the tests of what a report hides (VD-705.03, VD-705.08).
import { setTimeout as sleep } from "node:timers/promises";
import type { Served } from "./safety-api.ts";
import { type Creator } from "./safety-acts.ts";
import { type Answer, type Lab, owned, type Sender } from "./safety-kit.ts";

/** The channel gets its handle, the drama a title and a cover, all with a word in it that nobody may read once it is hidden. */
const SHOW = `with h as (insert into app.handles (handle, channel_id) values ('t' || substr(md5($2::text), 1, 20), $2::uuid)),
    m as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
      values ($3::uuid, $1::uuid, 'cover', 1, '{x}', 'm/cover-' || $1::text, 'ready', encode(sha256($1::text::bytea), 'hex'), md5($1::text), repeat('b', 64), '{"w": "marker-cover"}') returning id)
  update app.dramas d set title = 'Marker title', cover_id = m.id from m where d.id = $1::uuid`;
export async function onShow(db: Lab): Promise<Creator> {
  const made = await owned(db);
  await db.admin(SHOW, [made.d.id, made.d.channel, made.owner.id]);
  return made;
}
/** One more episode with a file of its own goes out. */
export async function newEpisode(db: Lab, { d, owner }: Creator): Promise<void> {
  const made = `insert into app.episodes (drama_id, owner_id, number)
    select $1, $2, max(number) + 1 from app.episodes where drama_id = $1 returning id`;
  const id = (await db.admin(made, [d.id, owner.id]))[0]?.id;
  await db.admin(
    `with m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
        values ($2::uuid, $1::uuid, $3::uuid, 'episode', 1, '{x}', 'm/' || $3::text, 'ready', encode(sha256($3::text::bytea), 'hex'), replace($3::text, '-', ''), repeat('b', 64), '{}') returning id)
      update app.episodes e set media_id = m.id from m where e.id = $3::uuid`,
    [d.id, owner.id, id],
  );
  await db.admin(
    "update app.episodes set state = 'published', published_at = now() where id = $1",
    [id],
  );
}
const PAGE_MS = 5_000; // the longest that one process keeps an answer after a change
/** The page of a drama once it answers with this status, or as it is after five seconds; and how long that took. */
export async function pageOf(
  { call }: Served,
  drama: string,
  status: number,
): Promise<Answer & { ms: number }> {
  const start = performance.now();
  for (;;) {
    const page = await call(`GET /public/dramas/${drama}`);
    const ms = performance.now() - start;
    if (page.status === status || ms > PAGE_MS) return { ...page, ms };
    await sleep(50);
  }
}
export const report = (
  { call }: Served,
  drama: string,
  { category, ...sender }: Sender & { category: string },
): Promise<Answer> => call("POST /public/reports", { kind: "drama", id: drama, category }, sender);
