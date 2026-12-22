// VD-516.01, VD-516.06, VD-516.07, VD-516.11: what the filter holds, and for whom.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { crowd, judged, lines, many, past, pick, send, tally, verdicts } from "./comment-crowd.ts";
import { at, stage } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @typedef {import("./social-world.ts").Person} Person */
/** @type {import("./social-world.ts").World} */
let w;
/** @type {Named} */
let creator;
let ep = "";
before(async () => {
  ({ w, creator, ep } = await stage("cmfilter", "app.comments"));
});
after(async () => {
  await w.close();
});
/** Numbered texts. @param {number} length @param {(n: string, at: number) => string} say */
const numbered = (length, say) => many(length, (n) => say(String(n), n));
/** @param {Person} who @param {string[]} words */
const ownWords = async (who, words) =>
  (await w.call("PUT /api/v1/creator/words", who, { words })).status;

const SLURS = ["kamina", "harami", "kutiya", "haramkhor", "haramzada", "bastard", "bitch"];
const OWN = Array.from("abcdefghij", (letter) => `bigsecret${letter}`);
/** Four hundred texts that must wait, and a hundred that say again what their writers said. @param {string} name */
async function planted(name) {
  const people = await crowd(w, 52);
  const texts = [
    ...numbered(100, (n) => `@${name} clip ${n} is on fan-clips-${n}.xyz`),
    ...numbered(100, (_, at) => `@${name} call 98765 4${String(1000 + at)}`),
    ...numbered(100, (n, at) => `@${name} tu ${pick(SLURS, at)} hai number ${n}`),
    ...numbered(100, (n, at) => `@${name} the ${pick(OWN, at)} is part ${n}`),
  ];
  const first = people.slice(40).map((who) => {
    const text = `@${name} this is what person ${who.id.slice(0, 4)} thinks`;
    return { who, episode: ep, id: randomUUID(), text };
  });
  await send(w, first);
  const again = many(9, () => first.map((line) => ({ ...line, id: randomUUID() })));
  return [...lines(people, ep, texts), ...again.flat().slice(0, 100)];
}
/** Reads what a second account can read, over and over while `state` is open. @param {Person} reader @param {string[]} ids @param {{ open: boolean }} state */
async function reading(reader, ids, state) {
  const pages = ["newest", "top"].map((order) => `public/episodes/${ep}/comments?order=${order}`);
  const own = ["me/inbox", `me/comments?episode=${ep}`];
  let reads = 0;
  for (let n = 0; state.open || n < 500; n += 1) {
    const id = pick(ids, n * 7);
    const paths = [...pages, ...own, `public/comments/${id}`, `public/comments/${id}/replies`];
    const seen = await Promise.all(paths.map((path) => w.call(`GET /api/v1/${path}`, reader)));
    const all = seen.map(({ text }) => text).join("");
    assert.equal(
      ids.find((one) => all.includes(one)),
      undefined,
    );
    assert.equal(seen[4]?.status, 404);
    reads += seen.length;
  }
  return reads;
}

test("500 planted comments, a hundred of each kind, are seen by nobody else at any moment", async () => {
  const reader = await w.named();
  assert.equal(await ownWords(creator, OWN), 200);
  const said = await planted(reader.handle);
  const ids = said.map(({ id }) => id);
  const state = { open: true };
  const writing = send(w, said).finally(() => {
    state.open = false;
  });
  const [reads] = await Promise.all([reading(reader, ids, state), writing]);
  const seen = tally(await verdicts(w, said));
  console.log(JSON.stringify({ evidence: "VD-516.01", planted: said.length, reads, ...seen }));
  assert.deepEqual(seen, { LINK: 100, NUMBER: 100, WORD: 100, OWNER_WORD: 100, REPEAT: 100 });
});

const LEVELS = ["none", "basic", "strict", "all"];
const AGAIN = "I say this one again";
/** Groups of twenty comments, why they wait, and at which levels. @type {[string, string[], string, string[]][]} */
const TABLE = [
  ["clean", numbered(20, (n) => `scene ${n} was so good`), "ALL", ["all"]],
  ["red list", numbered(20, (n) => `${n} tu kamina hai`), "WORD", LEVELS],
  ["numbers", numbered(20, (_, at) => `call 98765 43${String(100 + at)}`), "NUMBER", LEVELS],
  ["links", numbered(20, (n) => `see part${n}.example.com`), "LINK", LEVELS],
  [
    "own words",
    numbered(20, (n, at) => `${n} ${pick(["zebra", "पनौती"], at)} again`),
    "OWNER_WORD",
    LEVELS,
  ],
  ["about a child", numbered(20, (n) => `${n} minor porn`), "CHILD", LEVELS],
  ["mild words", numbered(20, (n) => `${n} kitna pagal hai`), "WORD", ["strict", "all"]],
  ["hidden in others", numbered(20, (n) => `${n} tukaminahai`), "WORD", ["strict", "all"]],
  ["said twice", numbered(20, () => AGAIN), "REPEAT", ["basic", "strict", "all"]],
  ["clean too", numbered(20, (n) => `song ${n} please`), "ALL", ["all"]],
];
/** @param {Person} who @param {string} level */
const choose = async (who, level) =>
  (await w.call("PUT /api/v1/creator/comment-level", who, { level })).status;
/** The two hundred comments under a new drama of this level. @param {string} level */
async function atLevel(level) {
  const owner = await w.named();
  const [episode = ""] = (await w.drama(owner, 1)).episodes;
  assert.equal(await ownWords(owner, ["zebra", "पनौती"]), 200);
  // Nobody has to choose Basic.
  if (level !== "basic") assert.equal(await choose(owner, level), 200);
  const texts = TABLE.flatMap(([, group]) => group);
  const said = lines(await crowd(w, 20), episode, texts);
  // Two people say one thing ten times. They said it before, so that none of the twenty is the first.
  const before = said.filter(({ text }, at) => text === AGAIN && at % 10 === 0);
  await send(
    w,
    before.map((line) => ({ ...line, id: randomUUID() })),
  );
  const earlier = "update app.comments set created_at = now() - interval '2 minutes'";
  await past(w, `${earlier} where episode_id = $1`, [episode]);
  await send(w, said);
  return await verdicts(w, said);
}

test("200 comments at four levels are held as the table says", async () => {
  for (const level of LEVELS) {
    const seen = await atLevel(level);
    for (const [index, [name, , reason, levels]] of TABLE.entries()) {
      const expected = levels.includes(level) ? { [reason]: 20 } : { shown: 20 };
      const group = seen.slice(index * 20, (index + 1) * 20);
      assert.deepEqual(tally(group), expected, `${name} at ${level}`);
    }
  }
});

test("a level holds from the next comment on, and never for what the creator says", async () => {
  /** @param {string} text */
  const verdict = async (text) => (await judged(w, ep, [text]))[0]?.reason;
  assert.equal(await verdict("ye pagal hai"), null);
  assert.equal(await choose(creator, "strict"), 200);
  assert.equal(await verdict("wo pagal hai"), "WORD");
  assert.equal(await choose(creator, "all"), 200);
  assert.equal(await verdict("so lovely"), "ALL");
  const mine = { id: randomUUID(), text: "Thank you all" };
  await w.call(`POST /api/v1/episodes/${ep}/comments`, creator, mine);
  assert.match(await w.newest(ep), /Thank you all/u);
  assert.equal(await choose(creator, "none"), 200);
  assert.equal(await verdict("ve pagal hain"), null);
  assert.equal(await choose(creator, "everything"), 400);
  const nobody = await w.call("PUT /api/v1/creator/comment-level", null, { level: "all" });
  assert.equal(nobody.status, 401);
  const rules = await w.call("GET /api/v1/creator/comment-rules", creator);
  assert.equal(at(rules.body, "level"), "none");
  assert.equal(await choose(creator, "basic"), 200);
});

test("a creator's word 1,001 is refused; a Hindi word of his own holds the next comment on his dramas only", async () => {
  const [owner, rival, me] = [await w.named(), await w.named(), await w.named()];
  const [here = ""] = (await w.drama(owner, 1)).episodes;
  const [there = ""] = (await w.drama(rival, 1)).episodes;
  const longest = "छुझुघु".repeat(10);
  const list = [...numbered(997, (n) => `secretword${n}`), "मनहूसियत", longest];
  assert.equal(await ownWords(owner, [...list, "one", "two"]), 400, "word 1,001");
  assert.deepEqual(tally(await judged(w, here, ["ye पनौती hai"])), { shown: 1 });
  assert.equal(await ownWords(owner, [...list, "पनौती"]), 200, "a thousand");
  const texts = ["फिर पनौती आ गई", "panauti aa gayi", "p.a.n.a.u.t.i", "pan*uti"];
  assert.deepEqual(tally(await judged(w, here, texts)), { OWNER_WORD: 4 });
  assert.deepEqual(tally(await judged(w, there, texts)), { shown: 4 });
  const paths = [
    "creator/words",
    "creator/comments",
    "creator/comment-rules",
    `me/comments?episode=${here}`,
    `public/episodes/${here}/comments`,
    `public/channels/${owner.handle}`,
  ];
  for (const who of [me, rival, null])
    for (const path of paths) {
      const answer = await w.call(`GET /api/v1/${path}`, who);
      assert.doesNotMatch(answer.text, /secretword|मनहूसियत/u, path);
    }
});

/** Pairs from the two lists and no more: a word for a child, and one that the list calls sexual. */
const PAIRS = {
  "minor/kid/child/10 year old": ["porn", "nude"],
  "bachi/nabalig/12 saal ki": ["porn", "nangi"],
  "बच्ची/नाबालिग/बच्चों": ["पोर्न", "नंगी"],
};
const ABOUT_A_CHILD = Object.entries(PAIRS).flatMap(([young, sexual]) =>
  young.split("/").flatMap((one) => sexual.map((other) => `${one} ${other}`)),
);
test("twenty lines about a child open twenty sealed cases in the same call and none reaches the creator", async () => {
  assert.equal(ABOUT_A_CHILD.length, 20);
  const said = lines(await crowd(w, 2), ep, ABOUT_A_CHILD);
  const ids = said.map(({ id }) => id);
  const cases = `select count(*) n from app.cases s join app.comments c on c.id = s.target_id where s.target_kind = 'comment'
    and c.id = any ($1::uuid[]) and s.category = 'child_safety' and s.sealed and s.state = 'open' and s.seen = c.body`;
  for (const [n, line] of said.entries()) {
    await send(w, [line]);
    assert.equal(await w.count(cases, [ids]), n + 1, line.text);
  }
  assert.deepEqual(tally(await verdicts(w, said)), { CHILD: 20 });
  const lists = ["held", "hidden", "shown", "unanswered"].map((s) => `creator/comments?state=${s}`);
  for (const path of [...lists, `public/episodes/${ep}/comments?order=newest`]) {
    const { text } = await w.call(`GET /api/v1/${path}`, creator);
    assert.equal(
      ids.find((id) => text.includes(id)),
      undefined,
      path,
    );
  }
});
