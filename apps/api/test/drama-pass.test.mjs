// VD-305, VD-307 and VD-321: how long a pass lives, how it is renewed, numbered, blocked and kept for a download.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  viewer,
  stranger,
  dramaA,
  dramaB,
  sites,
  passAt,
  pass,
  grant,
  granted,
  minutes,
  number,
  code,
} from "../../../db/test/play-lab.ts";
import { get } from "../../../db/test/edge-lab.ts";
import { user, admin, ms, newAccount, wait, rowsOf, read } from "../../../db/test/drama-lab.ts";

test("a pass lives 30 minutes to 2 hours, is renewed well before its end, and never after a revoke", async () => {
  const site = sites.cloudfront;
  const { who, id, body } = await granted(site, dramaA.id);
  const left = minutes(body.passes[0].expires_at);
  assert.ok(left >= 30 && left <= 120, `${left} minutes`);
  assert.equal(body.passes[0].access_until, null, "this grant has no end");
  const part = minutes(body.renew_after) / left;
  assert.ok(part >= 0.39 && part <= 0.7, `renew at ${part} of its life`);
  assert.ok(left - minutes(body.renew_after) >= 30, "half an hour without the API stops nobody");
  await admin.query("update app.grants set revoked_at = now() where id = $1", [id]);
  const again = await pass(site.api, dramaA.id, who);
  assert.deepEqual([again.status, await code(again)], [403, "EPISODE_LOCKED"]);
  const two = await granted(site, dramaA.id);
  const second = await grant(two.who, dramaA.id);
  await admin.query("update app.grants set revoked_at = now() where id = $1", [two.id]);
  assert.equal(
    (await pass(site.api, dramaA.id, two.who)).status,
    200,
    "the other grant still holds",
  );
  await admin.query("update app.grants set revoked_at = now() where id = $1", [second]);
  assert.equal((await pass(site.api, dramaA.id, two.who)).status, 403);
});

test("a grant that ends: the pass goes on 10 minutes for the open episode, says both times, and is not asked for again", async () => {
  const site = sites.cloudfront;
  const end = new Date(Date.now() + 5 * 60_000);
  const { who, id, body } = await granted(site, dramaA.id, end);
  const [one] = body.passes;
  assert.equal(Math.floor(ms(one.access_until) / 1000), Math.floor(ms(end) / 1000));
  assert.equal(ms(one.expires_at) - ms(one.access_until), 600_000);
  assert.equal(body.renew_after, null, "50,000 phones do not come back at midnight");
  await admin.query("update app.grants set valid_until = now() where id = $1", [id]);
  assert.equal((await pass(site.api, dramaA.id, who)).status, 403);
});

test("a grant that begins tomorrow opens nothing yet", async () => {
  const who = await newAccount();
  const id = await grant(who, dramaA.id);
  const begin = "update app.grants set valid_from = now() + $2::interval where id = $1";
  await admin.query(begin, [id, "1 day"]);
  assert.equal(await code(await pass(sites.cloudfront.api, dramaA.id, who)), "EPISODE_LOCKED");
  await admin.query(begin, [id, "-1 second"]);
  assert.equal((await pass(sites.cloudfront.api, dramaA.id, who)).status, 200);
});

test("every pass has its own number inside the signed part; dropped, changed or swapped it opens nothing", async () => {
  for (const [name, site] of Object.entries(sites)) {
    const { who, body } = await granted(site, dramaA.id);
    const [one] = body.passes;
    const [two] = (await read(await pass(site.api, dramaA.id, who))).passes;
    const path = `${String(dramaA.episodes[5].package)}/master.m3u8`;
    assert.match(String(number(one)), /^[0-9a-f]{16}$/u, name);
    assert.notEqual(number(one), number(two), name);
    const texts = [JSON.stringify([one, two]), JSON.stringify([one, two]).replaceAll("-", "")];
    for (const id of [who.id, who.id.replaceAll("-", "")])
      assert.ok(!texts.join().includes(id), "nothing in the address names the account");
    assert.equal((await get(one, path)).status, 200, name);
    /** @param {(text: string) => string} f */
    const with_ = (f) => ({ base: f(one.base), query: f(one.query) });
    for (const bad of [
      with_((x) => x.replace(/&?v=[0-9a-f]{16}/u, "")),
      with_((x) => x.replace(String(number(one)), String(number(two)))),
      with_((x) => x.replace(String(number(one)), "0".repeat(16))),
    ])
      assert.equal((await get(bad, path)).status, 403, name);
    const rows = await rowsOf(
      "select viewer_id, drama_id, ends_at from app.passes where number = $1",
      [number(one)],
    );
    assert.deepEqual([rows.length, rows[0].viewer_id, rows[0].drama_id], [1, who.id, dramaA.id]);
    assert.ok(rows[0].ends_at >= new Date(one.expires_at), "the record outlives the pass");
  }
  await assert.rejects(user.query("select * from app.passes"), { code: "42501" });
  await assert.rejects(
    user.query(
      "insert into app.passes (day, number, viewer_id, drama_id, ends_at) values (current_date, repeat('a', 16), $1, $2, now())",
      [viewer.id, dramaA.id],
    ),
    { code: "42501" },
  );
});

test("a blocked viewer gets no new pass, for one drama or for all", async () => {
  const site = sites.cloudfront;
  const { who } = await granted(site, dramaA.id);
  await grant(who, dramaB.id);
  /** @param {string | null} drama */
  const block = (drama) =>
    admin.query(
      "insert into app.pass_blocks (viewer_id, drama_id, case_ref, reason) values ($1, $2, 'CASE-1', 'SHARED_PASS')",
      [who.id, drama],
    );
  await block(dramaA.id);
  const refused = await pass(site.api, dramaA.id, who);
  assert.deepEqual([refused.status, await code(refused)], [403, "FORBIDDEN"]);
  assert.equal((await pass(site.api, dramaB.id, who)).status, 200);
  await block(null);
  assert.equal((await pass(site.api, dramaB.id, who)).status, 403);
  await admin.query("update app.pass_blocks set until = now() where viewer_id = $1", [who.id]);
  assert.equal((await pass(site.api, dramaA.id, who)).status, 200);
  await assert.rejects(
    admin.query("insert into app.pass_blocks (viewer_id, reason) values ($1, 'SHARED_PASS')", [
      who.id,
    ]),
    { code: "23502" },
    "no cut without a case",
  );
});

test("a pass asked for in the moment of the block waits for it and is refused", async () => {
  const site = sites.cloudfront;
  const { who } = await granted(site, dramaA.id);
  await admin.query("begin");
  await admin.query(
    "insert into app.pass_blocks (viewer_id, case_ref, reason) values ($1, 'CASE-2', 'SHARED_PASS')",
    [who.id],
  );
  const asked = pass(site.api, dramaA.id, who);
  await wait(200);
  await admin.query("commit");
  assert.equal((await asked).status, 403);
});

test("a download pass ends at the earlier of 7 days and the end of the grant", async () => {
  const { api } = sites.cloudfront;
  /** @param {Date | null} until */
  const ends = async (until) => {
    const { who } = await granted(sites.cloudfront, dramaA.id, until);
    const [one] = (await read(await passAt(api, `${String(dramaA.id)}/pass?download=1`, who)))
      .passes;
    return ms(one.expires_at);
  };
  const days = ((await ends(null)) - Date.now()) / 86_400_000;
  assert.ok(days > 6.99 && days <= 7, `${days} days`);
  const three = new Date(Date.now() + 3 * 86_400_000);
  assert.equal(Math.floor((await ends(three)) / 1000), Math.floor(ms(three) / 1000));
  assert.equal(
    await code(await passAt(api, `${String(dramaA.id)}/pass?download=1`, stranger)),
    "EPISODE_LOCKED",
  );
});
