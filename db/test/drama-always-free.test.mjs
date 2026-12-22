// VD-112.01, VD-112.02 (plan 07): the five free episodes by plain SQL as both logins, and the access answer of everyone.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { only, outcome } from "./drama.ts";
import { Studio } from "./drama-studio.ts";

/** @typedef {import("./drama.ts").Account} Account */
/** @type {Studio} */
let studio;
before(async () => {
  studio = await Studio.open("always_free");
});
after(() => studio.s.close());

const FIRST_FIVE = [1, 2, 3, 4, 5];
/** What each of these viewers hears about these episodes of a drama. @param {string} id @param {(Account | null)[]} viewers @param {number[]} numbers */
async function words(id, viewers, numbers = FIRST_FIVE) {
  const ids = await studio.s.seed(
    "select id from app.episodes where drama_id = $1 and number = any ($2) order by number",
    [id, numbers],
  );
  assert.equal(ids.length, numbers.length);
  const ask = "select app.episode_access(id) as word from unnest($1::uuid[]) id";
  const heard = await Promise.all(
    viewers.map((who) => studio.s.as(who, ask, [ids.map((one) => one.id)])),
  );
  return heard.flat().map((row) => row.word);
}

const COLUMNS = "channel_id, owner_id, title, language, genres, rating, ai_made, free_episodes";
const NEW = `insert into app.dramas (${COLUMNS})`;
const DETAILS = "channel_id, owner_id, title, language, genres, rating, ai_made";
/** Five ways to ask, four forms of each. $1 is a drama that is out with eight episodes, $2 a draft that gives seven. */
const FORMS = {
  insert: [
    `${NEW} select ${DETAILS}, 4 from app.dramas where id in ($1, $2)`,
    `${NEW} select channel_id, owner_id, 'N', 'hi', '{family}', 'U', false, 0 from app.dramas where id in ($1, $2)`,
    `${NEW} select ${DETAILS}, null from app.dramas where id in ($1, $2)`,
    `${NEW} select ${DETAILS}, n from app.dramas, unnest(array[6, 1]) n where id in ($1, $2)`,
  ],
  update: [
    "update app.dramas set free_episodes = 4 where id = $1 and $2::uuid is not null",
    "update app.dramas set free_episodes = 4 where id = $2 and $1::uuid is not null",
    "update app.dramas set free_episodes = null where id in ($1, $2)",
    "update app.dramas set free_episodes = -5 where id in ($1, $2)",
  ],
  copy: [
    `${NEW} select ${DETAILS}, free_episodes - 3 from app.dramas where id in ($1, $2)`,
    `insert into app.dramas (id, ${COLUMNS}) select id, ${COLUMNS} from app.dramas where id in ($1, $2)
       on conflict (id) do update set free_episodes = 4`,
    `merge into app.dramas d using (select id, free_episodes / 2 as free from app.dramas where id in ($1, $2)) c on c.id = d.id
       when matched then update set free_episodes = c.free`,
    `with c as (select * from app.dramas where id in ($1, $2)) ${NEW}
       select ${DETAILS}, (select count(*) from app.episodes e where e.drama_id = c.id and e.number < 4) from c`,
  ],
  bulk: [
    "update app.dramas set free_episodes = free_episodes - 3 where $1::uuid is not null and $2::uuid is not null",
    "update app.dramas set free_episodes = least(free_episodes, 4) where $1::uuid is not null and $2::uuid is not null",
    "update app.dramas d set free_episodes = x.free from (values ($1::uuid, 5), ($2::uuid, 4)) x (id, free) where d.id = x.id",
    `update app.dramas d set free_episodes = (select count(*) from app.episodes e where e.drama_id = d.id and e.number between 1 and 3)
       where d.id in ($1, $2)`,
  ],
  "season move": [
    "update app.episodes set season = 2 where drama_id = $1 and number > 2 and $2::uuid is not null",
    "update app.episodes set season = 2, number = number - 2 where drama_id = $1 and number > 2 and $2::uuid is not null",
    "update app.episodes set season = 2, number = number + 100 where drama_id = $1 and number < 6 and $2::uuid is not null",
    `with moved as (update app.episodes set season = 2 where drama_id in ($1, $2) and number > 2 returning drama_id)
       update app.dramas set free_episodes = 2 where id in (select drama_id from moved)`,
  ],
};

/** A number under five, no number, a released number, an episode that was free, and a login without the right.
 * @type {Set<number | string>} */
const RULES = new Set(["23514", "23502", "TR001", "TR007", "42501"]);

test("VD-112.01 insert, update, copy, bulk and season move, as the API login and as the worker: 40 tries, none gives fewer or locks one", async () => {
  const [out, draft] = [
    await studio.released(8),
    await studio.slots(8, { free_episodes: 7, title: "Draft" }),
  ];
  const { s, creator } = studio;
  const [guest, holder] = [null, await s.account()];
  /** @type {[string, (sql: string) => ReturnType<typeof s.as>][]} */
  const logins = [
    ["API", (sql) => s.as(creator, sql, [out, draft])],
    ["worker", (sql) => s.asWorker(sql, [out, draft])],
  ];
  let tries = 0;
  for (const [login, run] of logins)
    for (const [kind, forms] of Object.entries(FORMS))
      for (const [i, sql] of forms.entries()) {
        tries += 1;
        const note = `${login}, ${kind} ${i + 1}`;
        const end = await outcome(run(sql));
        // Only the label of a season may move, and it locks nothing.
        const label = kind === "season move" && i === 0;
        assert.ok(label ? end === 0 : RULES.has(end), `${note}: ${end}`);
        const low = "select from app.dramas where free_episodes < 5 or free_episodes is null";
        assert.equal((await s.seed(low)).length, 0, note);
        assert.deepEqual(await words(out, [guest, holder]), Array(10).fill("free"), note);
        assert.deepEqual(await words(out, [guest], [6, 7, 8]), Array(3).fill("locked"), note);
      }
  assert.equal(tries, 40);
  const left = await s.seed("select free_episodes as n from app.dramas order by free_episodes");
  assert.deepEqual(
    left.map((row) => row.n),
    [5, 7],
    "no new drama, and both as they were",
  );
});

/** Five dramas that are out: plain, twelve free, wholly free, for sixteen and up, and in two seasons. */
async function five() {
  const grown = { rating: "UA16", descriptors: ["violence"] };
  const [plain, twelve, whole, sixteen, seasons] = [
    await studio.released(8),
    await studio.released(13, { free_episodes: 12 }),
    await studio.released(6, { free_episodes: 6 }),
    await studio.released(8, grown),
    await studio.released(8),
  ];
  await studio.set(whole, "completed = true");
  await studio.episodes(seasons, [3, 8], "season = 2");
  return { plain, twelve, all: [plain, twelve, whole, sixteen, seasons] };
}
/** A guest, a holder, one whose grant ended, one whose was taken back, one who is blocked, and the creator. @param {string[]} dramas */
async function everyone(dramas) {
  const { s, creator } = studio;
  /** @param {string} until @param {string | null} revoked */
  const holder = async (until, revoked = null) => {
    const who = await s.account();
    await s.seed(
      `insert into app.grants (account_id, drama_id, source, source_key, valid_until, revoked_at)
       select $1, d, 'promo', gen_random_uuid()::text, $3::timestamptz, $4::timestamptz from unnest($2::uuid[]) d`,
      [who.id, dramas, until, revoked],
    );
    return who;
  };
  const blocked = await holder("infinity");
  // Staff cut him off every drama, and the creator blocked him.
  await s.asWorker(
    "insert into app.pass_blocks (viewer_id, drama_id, case_ref, reason) select $1, d, 'T-1', 'SHARED_ACCOUNT' from unnest($2::uuid[]) d",
    [blocked.id, dramas],
  );
  const block = "insert into app.blocks (owner_id, account_id) values ($1, $2)";
  await s.as(creator, block, [creator.id, blocked.id]);
  const [expired, revoked] = [await holder("yesterday"), await holder("infinity", "yesterday")];
  return [null, await holder("infinity"), expired, revoked, blocked, creator];
}

test("VD-112.02 guest, holder, expired, revoked, blocked and owner on episodes 1 to 5 of five dramas: 150 of 150 free", async () => {
  const { plain, twelve, all } = await five();
  const viewers = await everyone(all);
  const heard = [];
  for (const id of all) heard.push(...(await words(id, viewers)));
  assert.deepEqual(heard, Array(150).fill("free"));
  const [guest, holder, expired, revoked, , owner] = await words(plain, viewers, [6]);
  assert.deepEqual(
    [guest, holder, expired, revoked, owner],
    ["locked", "granted", "locked", "locked", "granted"],
    "the same people differ behind the wall",
  );
  assert.equal(only(await words(twelve, [null], [12])), "free", "who gives twelve gives them all");
});
