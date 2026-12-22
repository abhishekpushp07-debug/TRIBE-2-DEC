// VD-414.08, VD-413.21 (plan 07): the other names of a drama: a second title, spellings, lead actors and story words.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { creator, key, released } from "./drama-api.ts";
import { times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { inHindi, inRoman, titleOf } from "./search-titles.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_names");
after(() => app.close());
/** @type {Awaited<ReturnType<typeof creator>>} */
let me;
/** @type {string} */
let id;
before(async () => {
  me = await creator(app.s, app.call);
  id = (await released(app.s, app.call, [me.account, 5])).id;
  await app.s.seed(
    `with c as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
       select owner_id, id, 'cover', 1, '{x}', gen_random_uuid()::text, 'ready', repeat('a', 64), repeat('c', 32), repeat('b', 64), '{}' from app.dramas where id = $1 returning id)
     update app.dramas set cover_id = c.id, title = 'गुमशुदा ख़त' from c where dramas.id = $1`,
    [id],
  );
});
const NAMES = {
  title: { name: "The Lost Letter", language: "en" },
  spellings: ["Gumshuda Khat", "Gum Shuda Chitthi"],
  actors: ["Naina Kapoor", "अर्जुन राठौर"],
  story: ["contract marriage", "बदला"],
};
/** @param {object} body @param {{ id: string, token: string } | undefined} [as] */
const send = (body, as = me.account) =>
  app.call(`POST /api/v1/dramas/${id}/names`, { as, key: key(), body });
/** @param {string} q */
const finds = async (q) => (await app.ids(q)).includes(id);
/** Asks until the search agrees; a copy in the process lives up to 5 s. @param {string} q @param {boolean} wanted */
async function until(q, wanted) {
  for (let left = 50; left > 0; left -= 1) {
    if ((await finds(q)) === wanted) return;
    await new Promise((done) => setTimeout(done, 200));
  }
  assert.fail(`${q}: not ${String(wanted)} within 10 s`);
}

test("VD-414.08, VD-413.21 every other name finds the drama, in any script, and a removed one does not", async () => {
  const saved = await send(NAMES);
  assert.equal(saved.status, 200, saved.text);
  const read = await app.call(`GET /api/v1/dramas/${id}/names`, { as: me.account });
  assert.deepEqual(JSON.parse(read.text), { ...NAMES, held: [] });
  const typed = [
    "गुमशुदा ख़त",
    "the lost letter",
    "gumshuda khat",
    "gum shuda chitthi",
    "naina kapoor",
    "नैना कपूर",
    "arjun rathore",
    "contract marriage",
    "कॉन्ट्रैक्ट मैरिज",
    "badla",
  ];
  for (const q of typed) await until(q, true);
  const { body } = await app.ask("the lost letter");
  assert.deepEqual(body.dramas[0]?.title_other, NAMES.title);
  await send({ ...NAMES, title: null, actors: ["Naina Kapoor"], story: [] });
  for (const q of ["the lost letter", "arjun rathore", "contract marriage"]) await until(q, false);
  assert.equal(await finds("naina kapoor"), true);
});

/** @type {[string, string][]} */
const WORDS = JSON.parse(
  readFileSync(new URL("../../tests/drama/words-100.json", import.meta.url), "utf8"),
);
const ENGLISH = [
  "contract marriage",
  "secret billionaire",
  "office romance",
  "hidden identity",
  "second chance",
  "fake wedding",
  "twin sisters",
  "lost heir",
  "arranged marriage",
  "boss lady",
  "double revenge",
  "village love",
  "single mother",
  "royal family",
  "stolen throne",
  "last witness",
];
test("VD-413.21 100 searches by a lead actor or a story word, in Hindi, Roman and English, find the drama in the top five", async (t) => {
  /** What a creator wrote, and what a viewer types: every second one is written in Roman and typed in Hindi. */
  const names = [
    ...times(50, (n) => {
      const actor = titleOf(70_000 + n, 90_000).slice(0, 2);
      return { kind: "actor", written: inHindi(actor), typed: inRoman(actor) };
    }),
    ...WORDS.slice(40, 74).map(([written, typed]) => ({ kind: "story", written, typed })),
    ...ENGLISH.map((text) => ({ kind: "story", written: text, typed: text })),
  ].map(({ kind, written, typed }, n) =>
    n % 2 === 0 ? { kind, written, typed } : { kind, written: typed, typed: written },
  );
  assert.equal(names.length, 100);
  // Among 400 others, whose titles are made of the same syllables.
  const ids = await release(
    app.s,
    times(500, (n) => ({ title: inHindi(titleOf(80_000 + n, 90_000)) })),
  );
  await app.s.seed(
    `insert into app.search_names (drama_id, kind, place, name, language, plain)
     select x.id, x.kind, 1, x.name, null, x.name from json_to_recordset($1) as x (id uuid, kind text, name text)`,
    [JSON.stringify(names.map(({ kind, written }, n) => ({ id: ids[n], kind, name: written })))],
  );
  const missed = await app.near(
    names.map(({ typed }) => typed),
    ids,
    5,
  );
  t.diagnostic(`missed ${missed.length} of 100: ${missed.join(", ")}`);
  assert.ok(missed.length <= 5);
});

test("VD-414.08 a sixth spelling or an eleventh actor is refused, and so is a link", async () => {
  const wrong = [
    { ...NAMES, spellings: times(6, (n) => `Khat ${n}`) },
    { ...NAMES, actors: times(11, (n) => `Kalakar ${n}`) },
    { ...NAMES, story: times(6, (n) => `Baat ${n}`) },
    { ...NAMES, title: { name: "x", language: "zz" } },
    { ...NAMES, spellings: ["www.example.com"] },
    { ...NAMES, actors: ["98765 43210"] },
    { ...NAMES, spellings: ["x".repeat(121)] },
    { ...NAMES, spellings: ["Same", "Same"] },
    { ...NAMES, more: 1 },
  ];
  for (const body of wrong) {
    const answer = await send(body);
    assert.deepEqual(
      [answer.status, answer.body.code],
      [400, "VALIDATION_FAILED"],
      JSON.stringify(body),
    );
  }
});

test("VD-414.08 a blocked word is held: its creator sees that, nobody finds it", async () => {
  const saved = await send({ ...NAMES, spellings: ["Kamina Khat", "Gumshuda Khat"] });
  assert.equal(saved.status, 200, saved.text);
  assert.deepEqual(JSON.parse(saved.text).held, ["Kamina Khat"]);
  await until("the lost letter", true);
  assert.equal(await finds("kamina"), false);
});

test("VD-414.08 another account, a guest and an ended session change and read nothing", async () => {
  const [stranger, ended] = [await app.s.account(), await app.s.account()];
  const other = await creator(app.s, app.call);
  await app.s.seed("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  for (const as of [stranger, other.account]) {
    assert.equal((await send(NAMES, as)).status, 404);
    assert.equal((await app.call(`GET /api/v1/dramas/${id}/names`, { as })).status, 404);
  }
  const path = `/api/v1/dramas/${id}/names`;
  assert.equal((await app.call(`GET ${path}`)).status, 401);
  assert.equal((await app.call(`POST ${path}`, { key: key(), body: NAMES })).status, 401);
  assert.equal((await send(NAMES, ended)).status, 401);
});
