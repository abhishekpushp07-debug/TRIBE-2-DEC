// VD-301 to VD-305: signed play addresses, checked by a local edge that refuses the way the suppliers do.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  creator,
  viewer,
  stranger,
  dramaA,
  dramaB,
  sites,
  passAt,
  pass,
  grant,
  granted,
  code,
} from "../../../db/test/play-lab.ts";
import { get, KINDS } from "../../../db/test/edge-lab.ts";
import { admin, built, newAccount, newDrama, read } from "../../../db/test/drama-lab.ts";

test("a pass opens every kind of file of its own drama and nothing of another, at both suppliers", async () => {
  for (const [name, site] of Object.entries(sites)) {
    const { body } = await granted(site, dramaA.id);
    assert.equal(body.passes.length, 1, name);
    assert.deepEqual(
      body.episodes.map((/** @type {any} */ e) => e.number),
      [1, 2, 3, 4, 5, 6, 7, 8],
    );
    const six = body.episodes.find((/** @type {any} */ e) => e.number === 6);
    const signed = body.passes[six.pass];
    for (const file of [body.file, ...KINDS]) {
      const answer = await get(signed, `${String(six.path)}${String(file)}`);
      assert.equal(answer.status, 200, `${name} ${String(file)}`);
      assert.equal(answer.text, `${String(dramaA.episodes[5].package)}:${String(file)}`);
    }
    // The same pass on drama B, cold and warm.
    const other = { base: signed.base.replace(dramaA.id, dramaB.id), query: signed.query };
    assert.notEqual(other.base, signed.base);
    const b = await granted(site, dramaB.id);
    for (const file of KINDS) {
      const path = `${String(dramaB.episodes[5].package)}/${file}`;
      assert.equal((await get(other, path)).status, 403, `${name} cold ${file}`);
      assert.equal((await get(b.body.passes[0], path)).status, 200);
      assert.equal((await get(other, path)).status, 403, `${name} warm ${file}`);
    }
  }
});

test("no pass, an expired pass and a changed pass are refused on every kind of file, cached or not", async () => {
  const { openEdge } = await built("apps/api/dist/src/drama/playback/edge.js");
  for (const [name, site] of Object.entries(sites)) {
    const root = `p/${String(dramaA.id)}/`;
    const pkg = dramaA.episodes[6].package;
    const now = Math.floor(Date.now() / 1000);
    const sign = openEdge(site.env);
    const good = sign(root, now + 3600);
    const late = sign(root, now - 1);
    const bare = { base: `${String(site.env.EDGE_BASE_URL)}/${root}`, query: "" };
    const policy = /Policy=[^&]+/u;
    const longer =
      name === "bunny"
        ? { base: good.base.replace(String(now + 3600), String(now + 2 * 3600)), query: "" }
        : {
            base: good.base,
            query: good.query.replace(policy, policy.exec(sign(root, now + 2 * 3600).query)?.[0]),
          };
    for (const file of KINDS) {
      for (const bad of [bare, late, longer])
        assert.equal(
          (await get(bad, `${String(pkg)}/${file}`)).status,
          403,
          `${name} cold ${file}`,
        );
      assert.equal((await get(good, `${String(pkg)}/${file}`)).status, 200, `${name} ${file}`);
      for (const bad of [bare, late, longer])
        assert.equal(
          (await get(bad, `${String(pkg)}/${file}`)).status,
          403,
          `${name} warm ${file}`,
        );
    }
    assert.equal((await get(good, "../../etc/passwd")).status, 403);
  }
});

test("who gets a pass: only a live session with a live grant, or the owner", async () => {
  const { api } = sites.cloudfront;
  const none = await pass(api, dramaA.id, null);
  assert.deepEqual([none.status, await code(none)], [401, "NOT_AUTHENTICATED"]);
  await grant(viewer, dramaA.id);
  assert.equal((await pass(api, dramaA.id, viewer)).status, 200);
  const locked = await pass(api, dramaA.id, stranger);
  assert.equal(locked.status, 403);
  const body = await locked.text();
  assert.equal(JSON.parse(body).code, "EPISODE_LOCKED");
  for (const e of dramaA.episodes) assert.ok(!body.includes(e.package));
  const gone = await newAccount();
  await grant(gone, dramaA.id);
  await admin.query("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [
    gone.id,
  ]);
  const ended = await pass(api, dramaA.id, gone);
  assert.deepEqual([ended.status, await code(ended)], [401, "SESSION_EXPIRED"]);
  const hidden = await newDrama(creator.id, { released: 6, state: "hidden" });
  await grant(viewer, hidden.id);
  for (const id of [hidden.id, "00000000-0000-4000-8000-000000000000", "x"])
    assert.equal((await pass(api, id, viewer)).status, 404, id);
  const own = await read(await pass(api, dramaA.id, creator));
  assert.deepEqual(
    own.episodes.map((/** @type {any} */ e) => e.number),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
    "the owner also sees the draft",
  );
  const held = await newDrama(creator.id, { released: 6 });
  await admin.query("update app.dramas set held = true where id = $1", [held.id]);
  assert.equal(
    (await pass(api, held.id, creator)).status,
    404,
    "a drama the platform holds plays for nobody",
  );
});

test("a single-episode grant gives one pass per package, and it does not open the next episode", async () => {
  const site = sites.cloudfront;
  const who = await newAccount();
  await grant(who, dramaA.id, dramaA.episodes[5].id);
  await grant(who, dramaA.id, dramaA.episodes[7].id);
  const body = await read(await pass(site.api, dramaA.id, who));
  assert.deepEqual(
    body.episodes.map((/** @type {any} */ e) => [e.number, e.pass]),
    [
      [6, 0],
      [8, 1],
    ],
  );
  assert.equal(body.passes.length, 2);
  assert.equal(
    (await get(body.passes[0], `${String(body.episodes[0].path)}master.m3u8`)).status,
    200,
  );
  const seven = {
    base: body.passes[0].base.replace(dramaA.episodes[5].package, dramaA.episodes[6].package),
    query: body.passes[0].query,
  };
  assert.equal((await get(seven, "master.m3u8")).status, 403);
  const from = await read(await passAt(site.api, `${String(dramaA.id)}/pass?from=7`, who));
  assert.deepEqual(
    from.episodes.map((/** @type {any} */ e) => e.number),
    [8],
  );
});

test("no signed address, key or policy reaches the log", () => {
  for (const { api, env } of Object.values(sites)) {
    const out = api.logs.join("\n");
    assert.ok(!/Policy=|bcdn_token|Signature=|HS256-/u.test(out));
    assert.ok(!out.includes(String(env.EDGE_SIGNING_KEY)));
  }
});
