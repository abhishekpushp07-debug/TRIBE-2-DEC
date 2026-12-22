// VD-220: new videos for an episode, as the upload and the conversion leave them. Works on any test database: `run` is one
// statement of its administrator. Test data only.
import type { Json, Row } from "./drama-lab.ts";

export type Run = (sql: string, values: unknown[]) => Promise<Json>;
/** One file of an episode: its row, the folder of its package, and the checksum its verdict names. */
export interface Take {
  id: string;
  package: string;
  sha256: string;
}
const SENT = `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest, duration_ms)
  select e.owner_id, e.drama_id, e.id, 'episode', 1, '{x}', 'm/' || gen_random_uuid(), 'processing', encode(sha256(gen_random_uuid()::text::bytea), 'hex'),
    replace(gen_random_uuid()::text, '-', ''), repeat('c', 64), '{"v": 1, "card": "card.jpg"}', 88000 from app.episodes e where e.id = $1 returning id, package, sha256`;
const JUDGED = `insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst) values ($1, $2, $3, 'test', 'p', 0)`;

/** A new video of this episode, converted and judged. Only its last step is open: `settle` puts it where it belongs. */
export async function sent(run: Run, episode: string, verdict = "pass"): Promise<Take> {
  const [made] = await run(SENT, [episode]);
  await run(JUDGED, [made.id, made.sha256, verdict]);
  return made;
}
export const SETTLE = "select app.settle_media($1) as answer";
/** What the row of a file says now. */
export const standOf = async (run: Run, { id }: Pick<Take, "id">): Promise<Row> =>
  (
    await run("select state, reason, package, replaced_at from app.media_assets where id = $1", [
      id,
    ])
  )[0];
export const liveOf = async (run: Run, episode: string): Promise<string | null> =>
  (await run("select media_id from app.episodes where id = $1", [episode]))[0].media_id;
