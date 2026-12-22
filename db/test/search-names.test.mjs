// VD-414.08, VD-413.21 (plan 07): the other names of a drama: a second title, spellings, lead actors and story words.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { creator, key, released } from "./drama-api.ts";
import { times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";

const app = await openSearch("search_names", startApi);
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
