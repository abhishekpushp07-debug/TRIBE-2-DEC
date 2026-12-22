// A big channel for the Studio's speed (VD-601.08, .13): 100 dramas of 60 episodes in every state, a month of numbers, 20,000
// comments and 50,000 followers, beside 500 dramas of other people. The triggers are off, so their work is done here.
import { type Body, type Caller, creator, openApi } from "./drama-api.ts";
import type { Account, Stage } from "./drama.ts";

type Pair = readonly [hindi: string, typed: string];
const FIRST: Pair[] = [
  ["दिल", "dil"],
  ["प्यार", "pyar"],
  ["रानी", "rani"],
  ["बदला", "badla"],
  ["शादी", "shaadi"],
  ["मोहब्बत", "mohabbat"],
  ["गांव", "gaon"],
  ["दुल्हन", "dulhan"],
  ["राजा", "raja"],
  ["किस्मत", "kismat"],
];
const SECOND: Pair[] = [
  ["का सौदा", "ka sauda"],
  ["की कहानी", "ki kahani"],
  ["का घर", "ka ghar"],
  ["की दीवार", "ki deewar"],
  ["का राज़", "ka raaz"],
  ["की शाम", "ki shaam"],
  ["का वादा", "ka vaada"],
  ["की चाल", "ki chaal"],
  ["का सपना", "ka sapna"],
  ["की आग", "ki aag"],
];
/** The hundred titles, in Hindi and as people type them. */
export const TITLES: Pair[] = FIRST.flatMap(([a, x]) =>
  SECOND.map(([b, y]): Pair => [`${a} ${b}`, `${x} ${y}`]),
);
/** Ten episodes with a title of their own: drama number, episode number, title, and as people type it. */
export const NAMED: readonly (readonly [number, number, string, string])[] = [
  [3, 7, "पहली मुलाकात", "pehli mulakat"],
  [14, 21, "आखिरी खत", "aakhiri khat"],
  [25, 33, "मां की कसम", "maa ki kasam"],
  [36, 48, "बारिश की रात", "baarish ki raat"],
  [47, 5, "झूठा रिश्ता", "jhootha rishta"],
  [58, 60, "सच का सामना", "sach ka saamna"],
  [69, 12, "टूटा भरोसा", "toota bharosa"],
  [70, 1, "नई दुनिया", "nayi duniya"],
  [81, 44, "चोर कौन", "chor kaun"],
  [92, 9, "लाल चुनरी", "laal chunari"],
];

const DRAMA = `insert into app.dramas (channel_id, owner_id, title, title_key, language, genres, rating, ai_made, state, published_at, release_at, created_at)
  select c.id, c.owner_id, t.title, app.search_key(t.title), 'hi', '{family}', 'U', false, s.state, now() - t.n * interval '1 day', now() + interval '2 days', now() - t.n * interval '1 day'
  from app.channels c, unnest($2::text[]) with ordinality t (title, n),
    lateral (select (array['draft', 'scheduled', 'hidden', 'published', 'published', 'published', 'published', 'published', 'published', 'published'])[1 + t.n % 10] as state) s
  where c.id = $1`;
const EPISODES = `insert into app.episodes (drama_id, owner_id, number, state, published_at, media_id)
  select d.id, d.owner_id, n, case d.state when 'published' then 'published' else 'draft' end, now(), uuidv7()
  from app.dramas d, generate_series(1, $2::int) n where d.channel_id = $1`;
const FILES = `insert into app.media_assets (id, owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, duration_ms, package, digest, manifest)
  select e.media_id, e.owner_id, e.drama_id, e.id, 'episode', 1, '{x}', e.id::text, 'ready', repeat('a', 64), 90000,
    replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"card":"card.jpg"}'
  from app.episodes e join app.dramas d on d.id = e.drama_id where d.channel_id = $1`;

async function dramas(s: Stage, channel: string, [titles, count]: [string[], number]) {
  await s.seed(DRAMA, [channel, titles]);
  await s.seed(EPISODES, [channel, count]);
  await s.seed(FILES, [channel]);
}

/** Fills the channel of `of`; the dramas are numbered 1 to 100 as in TITLES, the first the newest. */
async function fillChannel(s: Stage, of: Account, channel: string): Promise<void> {
  for (const set of ["session_replication_role = replica", "synchronous_commit = off"])
    await s.seed(`set ${set}`);
  await dramas(s, channel, [TITLES.map(([hindi]) => hindi), 60]);
  for (let i = 0; i < 10; i += 1) {
    const [other] = await s.seed(
      "with a as (insert into app.accounts default values returning id) insert into app.channels (owner_id, name) select id, 'C' from a returning id",
    );
    if (other) await dramas(s, other.id, [Array.from({ length: 50 }, (_, n) => `D ${n}`), 40]);
  }
  for (const [drama, number, title] of NAMED)
    await s.seed(
      "update app.episodes e set title = $3, title_key = app.search_key($3) from app.dramas d where d.id = e.drama_id and d.channel_id = $4 and d.title = $1 and e.number = $2",
      [TITLES[drama - 1]?.[0], number, title, channel],
    );
  for (const sql of [
    `insert into app.episode_days (day, episode_id, drama_id, views, played_ms)
     select (now() at time zone 'Asia/Kolkata')::date - n, e.id, e.drama_id, abs(hashtext(e.id::text || n)) % 1000, 60000 from app.episodes e, generate_series(1, 30) n where e.owner_id = $1`,
    `insert into app.target_counts (target_id, metric, n) select e.id, 'comments', abs(hashtext(e.id::text)) % 500 from app.episodes e where e.owner_id = $1`,
    `insert into app.comments (id, episode_id, drama_id, owner_id, account_id, body, plain, state, created_at)
     select uuidv7(), e.id, e.drama_id, e.owner_id, gen_random_uuid(), 'Kya baat hai', 'kya baat hai', 'shown', now() - random() * interval '30 days'
     from (select * from app.episodes where owner_id = $1 order by id limit 2000) e, generate_series(1, 10)`,
    `insert into app.marks (account_id, target_id, kind, alerts, created_at)
     select gen_random_uuid(), c.id, 'follow', 'all', now() - random() * interval '90 days' from app.channels c, generate_series(1, 50000) where c.owner_id = $1`,
  ])
    await s.seed(sql, [of.id]);
  await s.seed("set session_replication_role = origin");
  await s.seed("vacuum analyze");
}

interface Big {
  s: Stage;
  call: Caller;
  account: Account;
  channel: Body;
  close: () => Promise<void>;
}
/** The API on a database with this channel in it. */
export async function openBig(...opening: Parameters<typeof openApi>): Promise<Big> {
  const { s, call, close } = await openApi(...opening);
  const { account, channel } = await creator(s, call);
  await fillChannel(s, account, channel.id);
  return { s, call, account, channel, close };
}

/** Asks `times` times, four at once: the milliseconds within which 95 of 100 were answered. */
export async function p95(times: number, ask: (i: number) => Promise<unknown>): Promise<number> {
  const took: number[] = [];
  let next = 0;
  const caller = async () => {
    while (next < times) {
      const [i, since] = [next, performance.now()];
      next += 1;
      await ask(i);
      took.push(performance.now() - since);
    }
  };
  await Promise.all(Array.from({ length: 4 }, caller));
  return Math.round(took.toSorted((a, b) => a - b)[Math.floor(times * 0.95)] ?? 0);
}
