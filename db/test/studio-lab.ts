// The known states of a drama on the Studio's home (VD-601): one maker for each, with what the home must answer.
import { type Stage, only } from "./drama.ts";

/** What the home says about one drama: its state, then the reason's code, whether it is a wait, episode and detail. */
type Told = readonly [string, string | null, boolean, number | null, string | null];
interface Known {
  told: Told;
  /** The files of episodes 1 to 5 that are not ready: state and reason. null: nothing was ever sent. */
  files?: Record<number, readonly [string, string | null] | null>;
  /** What is set on the drama itself. */
  set?: string;
  /** Statements on the finished drama; $1 is its id. */
  then?: readonly string[];
}
const draft = (code: string, episode: number | null = null, detail: string | null = null): Told => [
  "draft",
  code,
  false,
  episode,
  detail,
];
const drama = (change: string) => `update app.dramas set ${change} where id = $1`;
const PUBLISHED = [
  "update app.episodes set state = 'published', published_at = now() where drama_id = $1",
  drama("state = 'published', published_at = now()"),
];
const planned = (at: string) => [drama(`state = 'scheduled', release_at = now() ${at}`)];

/** Twenty-two states and what the home answers for each. */
export const KNOWN = {
  live: { told: ["live", null, false, null, null], then: PUBLISHED },
  "a wide film": {
    told: draft("VIDEO_FORMAT", 3, "NOT_VERTICAL"),
    files: { 3: ["rejected", "NOT_VERTICAL"], 4: ["rejected", "DAMAGED"] },
  },
  "a long film": {
    told: draft("VIDEO_LENGTH", 1, "TOO_LONG"),
    files: { 1: ["rejected", "TOO_LONG"] },
  },
  "a refused film": {
    told: draft("VIDEO_REFUSED", 5, "SAFETY_REJECTED"),
    files: { 5: ["rejected", "SAFETY_REJECTED"], 2: ["queued", null] },
  },
  "a failed conversion": {
    told: draft("CONVERSION_FAILED", 2, "CONVERSION_FAILED"),
    files: { 2: ["failed", "CONVERSION_FAILED"] },
  },
  "no cover": { told: draft("COVER_MISSING"), set: "cover_id = null" },
  "a language that opens later": { told: draft("LANGUAGE_NOT_OPEN"), set: "language = 'ta'" },
  "no genre": { told: draft("GENRE_MISSING"), set: "genres = '{}'" },
  "no rating": { told: draft("RATING_MISSING"), set: "rating = null" },
  "a rating without its reasons": { told: draft("RATING_REASON_MISSING"), set: "rating = 'UA13'" },
  "no answer about AI": { told: draft("AI_ANSWER_MISSING"), set: "ai_made = null" },
  "no word on the rights": {
    told: draft("RIGHTS_MISSING"),
    then: ["delete from app.drama_rights where drama_id = $1"],
  },
  "an upload that stopped": {
    told: draft("UPLOAD_UNFINISHED", 3),
    files: { 3: ["uploading", null] },
  },
  "three of the free five": { told: draft("FREE_FIVE_MISSING", 3), files: { 3: null, 5: null } },
  "all done, not out": { told: draft("NOT_RELEASED") },
  "a missed time": {
    told: ["scheduled", "MISSED_TIME", false, null, null],
    then: planned("- interval '1 hour'"),
  },
  "hidden by its creator": {
    told: ["hidden", "HIDDEN", false, null, null],
    then: [...PUBLISHED, drama("state = 'hidden'")],
  },
  "removed by us": {
    told: ["removed", "REMOVED", false, null, null],
    then: [...PUBLISHED, drama("state = 'removed'")],
  },
  "a file in the works": {
    told: ["draft", "CONVERTING", true, 3, null],
    files: { 3: ["processing", null] },
  },
  "a file with a person": {
    told: ["draft", "WAITING_FOR_CHECK", true, 3, null],
    files: { 2: ["queued", null], 3: ["review", "SAFETY_REVIEW"] },
  },
  "held by us": {
    told: ["held", "HELD", true, null, null],
    then: [...PUBLISHED, drama("held = true")],
  },
  "planned for the day after tomorrow": {
    told: ["scheduled", "SCHEDULED", true, null, null],
    then: planned("+ interval '2 days'"),
  },
} satisfies Record<string, Known>;

const DRAMA = `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made)
  select id, owner_id, $2, 'hi', '{family}', 'U', false from app.channels where id = $1 returning id`;
const PLACES =
  "insert into app.episodes (drama_id, owner_id, number) select id, owner_id, generate_series(1, 5) from app.dramas where id = $1";
const COVER = `with m as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
    select owner_id, id, 'cover', 1, '{x}', 'c/' || id, 'ready', repeat('a', 64), replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1}'
    from app.dramas where id = $1 returning id, drama_id)
  update app.dramas d set cover_id = m.id from m where d.id = m.drama_id`;
// A file that is not ready, with the job behind it as the worker leaves it: done after a verdict, 40 percent on its way.
const FILE = `with m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, reason)
    select e.owner_id, e.drama_id, e.id, 'episode', 1, '{x}', 'f/' || e.id, $3, $4 from app.episodes e where e.drama_id = $1 and e.number = $2 returning id)
  insert into app.media_jobs (asset_id, generation, state, step, percent)
    select id, 1, case when $3 = 'review' then 'done' else 'queued' end, 'convert', case when $3 = 'review' then 100 else 40 end from m where $3 <> 'uploading'`;

const EMPTY = `with e as (update app.episodes set media_id = null where drama_id = $1 and number = any ($2) returning id)
  delete from app.media_assets where episode_id in (select id from e)`;

/** A drama with nothing left to mend, but for what is named. Triggers run as they do for the platform. */
export async function known(s: Stage, channel: string, want: Known): Promise<string> {
  const { files = {}, set, then = [] } = want;
  const { id } = only(await s.seed(DRAMA, [channel, "Rang Manch"]));
  for (const sql of [PLACES, COVER]) await s.seed(sql, [id]);
  await s.ready(id);
  await s.seed(EMPTY, [id, Object.keys(files).map(Number)]);
  for (const [number, file] of Object.entries(files))
    if (file) await s.seed(FILE, [id, Number(number), ...file]);
  if (set !== undefined) await s.seed(`update app.dramas set ${set} where id = $1`, [id]);
  for (const sql of then) await s.seed(sql, [id]);
  return id;
}
