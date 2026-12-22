// VD-707.03, VD-707.04: the three ends of an appeal, and a won one lifts nothing but what it was about.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import {
  appealed,
  known,
  noticeOf,
  noticesOf,
  removed,
  seen,
  settled,
  taken,
} from "../../../db/test/appeal-kit.ts";
import { Desk } from "../../../db/test/safety-acts.ts";
import { served } from "../../../db/test/safety-api.ts";
import { removal } from "../../../db/test/safety-kit.ts";

const world = await served("results");
const { db, call } = world;
after(world.close);
const LINK = "https://gac.gov.in";
/** Everything a guest reads of a drama, and who holds what. @param {import("../../../db/test/safety-kit.ts").Drama} d */
async function whole(d) {
  const [first] = d.episodes;
  const [{ code, handle } = {}] = await db.admin(
    "select s.code, h.handle from app.share_codes s, app.handles h where s.drama_id = $1 and s.episode_id is null and h.channel_id = $2",
    [d.id, d.channel],
  );
  const paths = {
    page: `dramas/${d.id}`,
    link: `s/${String(code)}`,
    channel: `channels/${String(handle)}`,
    counts: `counts?ids=${[d.id, d.channel, first].join()}`,
    comments: `episodes/${String(first)}/comments`,
  };
  /** @type {Record<string, unknown>} */
  const all = {};
  for (const [name, path] of Object.entries(paths)) {
    const { status, body } = await call(`GET /public/${path}`);
    all[name] = [status, { ...body, as_of: 0 }];
  }
  all.grants = await db.admin("select * from app.grants where drama_id = $1", [d.id]);
  all.episodes = await db.admin(
    "select id, number, state, published_at from app.episodes where drama_id = $1 order by 2",
    [d.id],
  );
  return all;
}
/** @param {string} owner */
const strikes = (owner) =>
  db.admin("select level, voided_at is null as counts from app.strikes where account_id = $1", [
    owner,
  ]);

test("won: the drama is back with the same link, number, counts, comments and grants, and its strike is gone", async () => {
  const { d, owner } = await known(db);
  const before = await whole(d);
  assert.deepEqual(
    Object.values(before)
      .map((x) => (Array.isArray(x) ? x[0] : x))
      .slice(0, 5),
    [200, 200, 200, 200, 200],
  );
  await removal(db, { strike: true, drama: d });
  assert.equal((await seen(world, `dramas/${d.id}`, 410)).body.reason, "rules");
  assert.deepEqual(await strikes(owner.id), [{ level: "warning", counts: true }]);
  await settled(world, await appealed(world, owner, "removed"), { outcome: "overturned" });
  assert.equal((await seen(world, `dramas/${d.id}`, 200)).status, 200);
  let now = await whole(d);
  for (let i = 0; i < 50 && !isDeepStrictEqual(now, before); i++) now = await whole(d);
  assert.deepEqual(now, before);
  assert.deepEqual(await strikes(owner.id), [{ level: "warning", counts: false }]);
  const notice = await noticeOf(world, owner, "lifted");
  assert.deepEqual([notice.left, notice.level, notice.link], [null, "warning", null]);
  assert.match(JSON.stringify(notice.en), /Nothing else.*The warning that came with it is gone/su);
});

test("kept with a higher age rating: public again as UA16, no strike, and one notice with the way to go on", async () => {
  const { d, owner } = await known(db);
  await removal(db, { strike: true, drama: d });
  await seen(world, `dramas/${d.id}`, 410);
  const id = await appealed(world, owner, "removed");
  const higher = { outcome: "rated", rating: "UA16", descriptors: ["violence"] };
  const at = `POST /staff/appeals/${id}/decide`;
  const staff = await db.staff("reviewer");
  assert.equal((await call(at, { outcome: "rated" }, staff)).status, 400, "which rating?");
  assert.equal((await call(at, { ...higher, descriptors: [] }, staff)).status, 400, "and why?");
  await settled(world, id, higher);
  const page = await seen(world, `dramas/${d.id}`, 200);
  assert.deepEqual([page.status, page.body.rating, page.body.age_step], [200, "UA16", true]);
  assert.deepEqual(page.body.descriptors, ["violence"]);
  assert.deepEqual(await strikes(owner.id), [{ level: "warning", counts: false }]);
  const lower = db.as(owner.id, "update app.dramas set rating = 'UA7' where id = $1", [d.id]);
  await assert.rejects(lower, { code: "TR006" }, "the creator does not go below it");
  const kinds = (await noticesOf(world, owner)).map((n) => n.kind);
  assert.deepEqual(kinds.sort(), ["appeal_rated", "removed", "warning"]);
  const notice = await noticeOf(world, owner, "appeal_rated");
  assert.deepEqual([notice.detail, notice.link, notice.appeal], ["UA16", LINK, null]);
});

test("refused: the removal stays and costs nothing more: 0 new strikes", async () => {
  const { d, owner } = await known(db);
  await db.report(d.id, "violence");
  const place = { episode: d.episodes[1], second: 65 };
  const remove = { decision: "remove", strike: true, place };
  assert.equal((await (await (await Desk.open(world)).taken(d.id, remove))()).status, 200);
  const before = await strikes(owner.id);
  assert.deepEqual(before, [{ level: "warning", counts: true }]);
  await settled(world, await appealed(world, owner, "removed"), { outcome: "upheld" });
  assert.deepEqual(await strikes(owner.id), before);
  assert.equal((await seen(world, `dramas/${d.id}`, 410)).body.reason, "rules");
  const notice = await noticeOf(world, owner, "appeal_refused");
  assert.deepEqual([notice.rule, notice.link], ["violence", LINK]);
  assert.deepEqual([notice.episode, notice.second], [2, 65], "the place of the decision");
});

test("a strike and an age change have appeals of their own: a won one takes back that alone", async () => {
  const { d, owner } = await known(db);
  const staff = await db.staff("reviewer");
  const rate = { rating: "UA13", descriptors: ["language"] };
  assert.equal((await call(`POST /staff/dramas/${d.id}/rating`, rate, staff)).status, 200);
  await removal(db, { strike: true, drama: d });
  await settled(world, await appealed(world, owner, "warning"), { outcome: "overturned" });
  assert.deepEqual(await strikes(owner.id), [{ level: "warning", counts: false }]);
  assert.equal((await seen(world, `dramas/${d.id}`, 410)).status, 410, "the removal stays");
  await settled(world, await appealed(world, owner, "rated"), { outcome: "overturned" });
  const [row] = await db.admin(
    "select rating, descriptors, rating_floor, held from app.dramas where id = $1",
    [d.id],
  );
  assert.deepEqual(row, { rating: "U", descriptors: [], rating_floor: null, held: true });
  const kinds = (await noticesOf(world, owner)).map((n) => n.kind);
  assert.ok(kinds.includes("strike_lifted") && kinds.includes("rating_lifted"), kinds.join());
  assert.match(JSON.stringify((await noticeOf(world, owner, "strike_lifted")).en), /Your warning/u);
});

test("an ended channel is never kept with a rating; a rating its creator has raised since stays when ours goes", async () => {
  const [{ d, owner }, senior] = [await known(db), await db.staff("senior")];
  await removed(db, senior, await taken(db, senior, ["channel", d.channel, "channel_end"]));
  const id = await appealed(world, owner, "channel_ended");
  const higher = { outcome: "rated", rating: "UA16", descriptors: ["violence"] };
  const at = `POST /staff/appeals/${id}/decide`;
  assert.equal((await call(at, higher, await db.staff("reviewer"))).status, 409);
  await settled(world, id, { outcome: "overturned" });

  const rate = { rating: "UA7", descriptors: ["themes"] };
  assert.equal((await call(`POST /staff/dramas/${d.id}/rating`, rate, senior)).status, 200);
  await db.as(owner.id, "update app.dramas set rating = 'UA13' where id = $1", [d.id]);
  await settled(world, await appealed(world, owner, "rated"), { outcome: "overturned" });
  const [row] = await db.admin("select rating, rating_floor from app.dramas where id = $1", [d.id]);
  assert.deepEqual(row, { rating: "UA13", rating_floor: null });
});

test("two holds on one drama: the first appeal won, still 410 and the notice names the other; the second won, public again", async () => {
  const { d, owner } = await known(db);
  for (const rule of ["copyright", "nudity"])
    await db.worker("select app.restrict('drama', $1, 'hold', 'match', $2, null)", [d.id, rule]);
  const held = (await noticesOf(world, owner)).filter((n) => n.kind === "held");
  assert.deepEqual(held.map((n) => n.rule).sort(), ["copyright", "nudity"]);
  const answers = [];
  for (const rule of ["copyright", "nudity"]) {
    const notice = held.find((n) => n.rule === rule);
    const sent = await call(
      `POST /me/notices/${String(notice?.id)}/appeal`,
      { text: "please look again" },
      owner,
    );
    assert.equal(sent.status, 201);
    await settled(world, String(sent.body.id), { outcome: "overturned" });
    const page = await seen(world, `dramas/${d.id}`, rule === "nudity" ? 200 : 410);
    const lifted = await noticeOf(world, owner, "lifted");
    answers.push([page.status, lifted.rule, lifted.left]);
    if (rule === "nudity") continue;
    assert.equal(page.body.reason, "unavailable");
    assert.match(JSON.stringify(lifted.en), /another.*nudity/isu);
    assert.match(JSON.stringify(lifted.hi), /नग्नता/u);
  }
  assert.deepEqual(answers, [
    [410, "copyright", "nudity"],
    [200, "nudity", null],
  ]);
});
