// VD-217.06, VD-217.08. What follows every new version of captions: its words are read, and what may go out is laid beside the
// video under new names. No name is ever written twice, so a play that runs keeps every file it knows, and no video is touched.
import { isDeepStrictEqual } from "node:util";
import type { Pool, PoolClient } from "pg";
import { plain } from "@tribe/policy";
import { type CaptionLine, captionWords } from "@tribe/validators";
import type { Handler } from "../outbox.ts";
import { asWorker } from "../watch/tx.ts";
import { layCaptions, type Package, type Shelf } from "./caption-files.ts";
import { digestOf } from "./pack.ts";

interface Version {
  language: string;
  version: number;
  lines: CaptionLine[];
}
const WORKER = "captions";

const UNREAD = `select language, version, lines from app.caption_versions
  where episode_id = $1 and state = 'unchecked' and lines is not null order by created_at`;
const READ = `with bad as (select coalesce(array_agg(n::int order by n), '{}') as lines
    from unnest($4::text[]) with ordinality t (words, n) where app.held_word(words, null) is not null)
  update app.caption_versions set held_lines = bad.lines, state = case when bad.lines = '{}' then 'passed' else 'held' end
  from bad where episode_id = $1 and language = $2 and version = $3`;
/** The words of each line as the word lists know them. A file can hold 5,000 lines, so others get their turn in between. */
async function wordsOf(lines: readonly CaptionLine[]): Promise<string[]> {
  const words: string[] = [];
  for (const { text } of lines) {
    words.push(plain(captionWords(text)));
    if (words.length % 100 === 0) await new Promise((next) => setImmediate(next));
  }
  return words;
}
/** Reads the versions that nobody has read. When the check cannot answer they stay unread, and nobody else sees them. */
async function readWords(c: PoolClient, episode: string): Promise<void> {
  const { rows } = await c.query<Version>(UNREAD, [episode]);
  for (const { language, version, lines } of rows) {
    await c.query(READ, [episode, language, version, await wordsOf(lines)]);
  }
}

/** An episode with a video. */
interface Shown extends Package {
  media: string;
}
const SHOWN = `select m.id as media, 'p/' || m.drama_id || '/' || m.package || '/' as folder, m.duration_ms as ms,
    coalesce(m.manifest ->> 'playlist', 'master.m3u8') as playlist, coalesce(m.files, '{}') as files,
    (select coalesce(json_agg(l order by l.language), '[]') from app.live_captions(e.id) l) as tracks
  from app.episodes e join app.media_assets m on m.id = e.media_id and m.state = 'ready' and m.package is not null where e.id = $1`;
const shownOf = async (c: PoolClient, episode: string): Promise<Shown | undefined> =>
  (await c.query<Shown>(SHOWN, [episode])).rows[0];

/** From here on every new play has them. A change that came in between has its own event, or this one is tried again. */
async function show(c: PoolClient, episode: string, [before, next]: [Shown, Shown]): Promise<void> {
  await c.query("select from app.media_assets where id = $1 for update", [before.media]);
  if (!isDeepStrictEqual(await shownOf(c, episode), before))
    throw new Error("the episode has changed");
  const { files, playlist, tracks } = next;
  const manifest = { playlist, captions: tracks.map(({ language }) => language) };
  await c.query(
    "update app.media_assets set manifest = manifest || $2, files = $3, digest = $4, updated_at = now() where id = $1",
    [before.media, manifest, files, digestOf(files)],
  );
}
async function publish(shelf: Shelf, pool: Pool, episode: string): Promise<void> {
  const before = await asWorker(pool, WORKER, (c) => shownOf(c, episode));
  if (!before) return; // no video yet: when it comes it has an event of its own
  const next = structuredClone(before);
  await layCaptions(shelf, next);
  await asWorker(pool, WORKER, (c) => show(c, episode, [before, next]));
}

export function captionHandlers(shelf: Shelf | null, pool: Pool): Record<string, Handler> {
  return {
    "captions.changed": {
      persistent: true,
      remote: async ({ subject_id }) => {
        const episode = subject_id ?? "";
        try {
          await asWorker(pool, WORKER, (c) => readWords(c, episode));
        } finally {
          // Also with a dead word check: what was taken away must go.
          if (shelf) await publish(shelf, pool, episode);
        }
      },
      apply: () => Promise.resolve(),
    },
  };
}
