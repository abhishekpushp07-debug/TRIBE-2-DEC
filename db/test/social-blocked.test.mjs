// VD-517, VD-518: a blocked person reaches nobody he may not reach, whatever he writes and whenever he writes it, and
// nothing he sees says that he is blocked.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { at, items, stage } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @type {import("./social-world.ts").World} */
let w;
/** @type {Named} */
let creator;
let ep = "";
before(async () => {
  ({ w, creator, ep } = await stage("socblocked", "app.comments"));
});
after(async () => {
  await w.close();
});

/** @param {string} id */
const block = (id) => w.call(`PUT /api/v1/me/comments/${id}/block`, creator);
/** @param {string} state */
const list = async (state) =>
  (await w.call(`GET /api/v1/creator/comments?state=${state}`, creator)).text;
/** @param {Named} who */
const shown = (who) =>
  w.count("select count(*) n from app.comments where account_id = $1 and state = 'shown'", [
    who.id,
  ]);

test("whatever a blocked person writes or edits is in none of the creator's lists and cannot be let through", async () => {
  const [pest, fan] = [await w.named(), await w.named()];
  const [old, hidden] = [
    await w.said(pest, ep, "first words"),
    await w.said(pest, ep, "second words"),
  ];
  await w.call(`PUT /api/v1/creator/comments/${hidden}/hide`, creator);
  await block(old);
  const sent = [
    await w.said(pest, ep, "zzlink I know where you live www.example.com"),
    await w.said(pest, ep, "zzword tu kamina hai, dekh lunga"),
    await w.said(pest, ep, "zznumber Call 98765 43210 you coward"),
  ];
  await w.edit(pest, old, "zzold example.com");
  await w.edit(pest, hidden, "zzhidden still talking to you");
  await w.said(fan, ep, "please see example.com");
  for (const state of ["held", "hidden", "shown", "unanswered"])
    assert.doesNotMatch(await list(state), /zz/u, state);
  assert.match(await list("held"), /please see/u, "the others are still there");
  const ids = [...sent, old, hidden];
  const all = await w.call("PUT /api/v1/creator/comments", creator, { ids, show: true });
  assert.deepEqual(all.body, { changed: 0 });
  for (const id of ids) {
    const one = await w.call(`DELETE /api/v1/creator/comments/${id}/hide`, creator);
    assert.equal(one.status, 404);
  }
  assert.doesNotMatch(await w.newest(ep), /zz/u);
  await w.as(creator, "delete from app.blocks where account_id = $1", [pest.id]);
  assert.match(await list("held"), /zzlink/u, "without the block it waits like any other");
});

test("an edit that is still open on another connection does not slip past the block", async () => {
  const pest = await w.named();
  const [open, held] = [
    await w.said(pest, ep, "one line"),
    await w.said(pest, ep, "see example.com"),
  ];
  const change = `with x as (update app.comments set body = 'clean words', plain = ' clean words ', reason = null where id = $1 returning id)
    select pg_sleep(0.8)::text from x`;
  const editing = w.as(pest, change, [held]);
  await sleep(200);
  assert.equal((await block(open)).status, 200);
  await editing;
  assert.equal(await shown(pest), 0);
});

test("a writer who edits without a pause while the creator blocks him leaves nothing public", async () => {
  let [through, refused] = [0, 0];
  for (let round = 0; round < 40; round += 1) {
    const pest = await w.named();
    const [open, held] = [
      await w.said(pest, ep, "start line"),
      await w.said(pest, ep, "see example.com"),
    ];
    const writing = { on: true };
    const editing = (async () => {
      for (let n = 0; writing.on && n < 18; n += 1) {
        const answer = await w.edit(
          pest,
          held,
          n % 2 === 0 ? `clean ${n}` : `see example.com ${n}`,
        );
        if (answer.status !== 200) refused += 1;
      }
    })();
    await sleep(15 + (round % 4) * 5);
    assert.equal((await block(open)).status, 200);
    writing.on = false;
    await editing;
    through += (await shown(pest)) > 0 ? 1 : 0;
  }
  console.log(JSON.stringify({ evidence: "VD-517.03", rounds: 40, through, refused }));
  assert.deepEqual({ through, refused }, { through: 0, refused: 0 });
});

test("liking and answering his own comment works for a blocked or held writer as for any other", async () => {
  const [pest, held, fan, stranger] = [
    await w.named(),
    await w.named(),
    await w.named(),
    await w.named(),
  ];
  await block(await w.said(pest, ep, "hello there"));
  const unseen = await w.said(held, ep, "see example.com");
  const hidden = await w.said(held, ep, "a third line");
  await w.call(`PUT /api/v1/creator/comments/${hidden}/hide`, creator);
  /** @param {Named} who @param {string} id */
  const both = async (who, id) => {
    const liked = await w.call(`PUT /api/v1/me/comments/${id}/like`, who);
    const reply = { id: randomUUID(), text: "me again", parent_id: id };
    const answered = await w.call(`POST /api/v1/episodes/${ep}/comments`, who, reply);
    const opened = await w.call(`GET /api/v1/public/comments/${reply.id}`);
    return [liked.status, answered.status, opened.status];
  };
  assert.deepEqual(await both(fan, await w.said(fan, ep, "a normal line")), [200, 200, 200]);
  assert.deepEqual(await both(pest, await w.said(pest, ep, "after the block")), [200, 200, 404]);
  assert.deepEqual(await both(held, unseen), [200, 200, 404]);
  assert.deepEqual(await both(held, hidden), [200, 200, 404]);
  assert.deepEqual(await both(stranger, unseen), [404, 404, 404], "nobody else finds it");
});

test("new episodes of a creator the viewer blocked are not in his alerts, by drama or by channel", async () => {
  const [me, writer] = [await w.named(), await w.named()];
  const [mine, other] = [await w.drama(writer, 1), await w.drama(creator, 1)];
  await w.call(`PUT /api/v1/me/dramas/${mine.id}/follow`, me);
  await w.call(`PUT /api/v1/me/channels/${mine.channel}/follow`, me);
  await w.call(`PUT /api/v1/me/dramas/${other.id}/follow`, me);
  await w.admin.query("update app.marks set created_at = now() - interval '2 hours'");
  const second = await w.drama(writer, 1);
  const alerts = async () =>
    items((await w.call("GET /api/v1/me/alerts", me)).body).map((line) => at(line, "drama_id"));
  assert.deepEqual(new Set(await alerts()), new Set([mine.id, second.id, other.id]));
  const said = await w.said(writer, ep, "a word from the maker");
  await w.call(`PUT /api/v1/me/comments/${said}/block`, me);
  assert.deepEqual(await alerts(), [other.id]);
});
