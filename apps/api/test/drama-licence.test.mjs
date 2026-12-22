// VD-320.10: whoever may watch a sealed drama gets a permit for its key with the pass, and nobody else does. The licence server is
// a stand-in on this machine.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, atEnd, boot, ms, read, rowsOf } from "../../../db/test/drama-lab.ts";
import * as lab from "../../../db/test/play-lab.ts";
import { contentKey, startLicences } from "../../../scripts/drama/licence-double.ts";

const { sites, stranger } = lab;
const [A, B] = [String(lab.dramaA.id), String(lab.dramaB.id)];
const secrets = {
  LICENCE_KEY: "a key of this test that signs the permits",
  MEDIA_SEAL_SEED: "a seed of this test for the content keys",
};
let [late, held] = [0, 0];
const server = await startLicences(secrets, () => Date.now() + late);
atEnd(server.close);
const api = await boot({ ...sites.cloudfront.env, LICENCE_KEY: secrets.LICENCE_KEY });
const idOf = (/** @type {string} */ drama) => Buffer.from(drama.replaceAll("-", ""), "hex");

/** What the phone's player asks of the licence server: the key of a drama, with the permit of a pass or with none.
 * @param {string} drama @param {string | null | undefined} permit */
async function licence(drama, permit) {
  const r = await fetch(server.url, {
    method: "POST",
    headers: { authorization: `Bearer ${permit ?? ""}` },
    body: JSON.stringify({ kids: [idOf(drama).toString("base64url")], type: "temporary" }),
  });
  if (!r.ok) held += 1;
  return { status: r.status, body: r.ok ? await read(r) : null };
}
/** The answer of the pass route for the first drama and the permit in it, if any. @param {any} who */
async function asked(who) {
  const r = await lab.pass(api, A, who);
  const body = await read(r);
  return { status: r.status, permit: body.passes?.[0]?.licence, body };
}

test("VD-320.10 a live grant opens the key until the pass ends; ended, another account, another drama and hidden open nothing", async () => {
  const { who, id, body } = await lab.granted({ api }, A);
  const [{ licence: permit, expires_at }] = body.passes;
  const live = await licence(A, permit);
  const k = contentKey(secrets.MEDIA_SEAL_SEED, idOf(A).toString("hex"));
  assert.equal(live.status, 200);
  assert.deepEqual(live.body.keys, [
    { kty: "oct", kid: idOf(A).toString("base64url"), k: k.toString("base64url") },
  ]);
  assert.equal(live.body.expires_at, expires_at, "the licence ends in the second of the pass");

  const other = await asked(stranger);
  assert.deepEqual([other.status, other.permit], [403, undefined], "another account");
  assert.equal((await licence(A, other.permit)).status, 403);
  assert.equal((await licence(B, permit)).status, 403, "another drama");

  await rowsOf("update app.dramas set held = true where id = $1", [A]);
  const hidden = await asked(who);
  await rowsOf("update app.dramas set held = false where id = $1", [A]);
  assert.deepEqual([hidden.status, hidden.permit], [404, undefined], "hidden by staff");
  assert.equal((await licence(A, hidden.permit)).status, 403);

  await rowsOf("update app.grants set revoked_at = now() where id = $1", [id]);
  const ended = await asked(who);
  assert.deepEqual([ended.status, ended.permit], [403, undefined], "ended");
  assert.equal((await licence(A, ended.permit)).status, 403);
  late = ms(expires_at) - Date.now() + 1000;
  assert.equal((await licence(A, permit)).status, 403, "the old permit is over");
  late = 0;
  assert.equal(held, 5, "five of five without a licence");
});

test("VD-320.10 the permit ends with its pass: after 7 days, with the grant, and when it is renewed; a changed one opens nothing", async () => {
  const soon = new Date(Date.now() + 5 * 60_000);
  for (const until of [null, soon]) {
    const { body, who } = await lab.granted({ api }, A, until);
    const download = await read(await lab.passAt(api, `${A}/pass?download=1`, who));
    const renew = { body: { renew: body.renew } };
    const again = await read(await ask(api, `POST /api/v1/dramas/${A}/pass/renew`, renew));
    for (const { passes } of [body, download, again]) {
      const { body: given } = await licence(A, passes[0].licence);
      assert.equal(given.expires_at, passes[0].expires_at);
    }
  }
  const { body } = await lab.granted({ api }, A);
  const [head = "", claims = "", mark = ""] = String(body.passes[0].licence).split(".").map(String);
  const said = JSON.parse(Buffer.from(claims, "base64url").toString());
  assert.deepEqual(Object.keys(said), ["keys", "exp"], "no person stands in it");
  for (const change of [{ exp: Number(said.exp) + 1 }, { keys: [idOf(B).toString("hex")] }]) {
    const text = Buffer.from(JSON.stringify({ ...said, ...change })).toString("base64url");
    const drama = "keys" in change ? B : A;
    assert.equal((await licence(drama, `${head}.${text}.${mark}`)).status, 403);
  }
});

test("VD-320.10 no content key stands in any answer of ours, in a log or in a manifest, and without the setting there is no permit", async () => {
  const seal = { scheme: "cbcs", key: idOf(A).toString("hex") };
  await rowsOf(
    "update app.media_assets set manifest = manifest || jsonb_build_object('seal', $2::jsonb) where drama_id = $1",
    [A, seal],
  );
  const { who, body } = await lab.granted({ api }, A);
  const texts = [JSON.stringify(body), ...api.logs];
  for (const path of ["", "/next", "/episodes/1"])
    texts.push(await (await ask(api, `GET /api/v1/public/dramas/${A}${path}`)).text());
  const rows = await rowsOf("select manifest::text as text from app.media_assets");
  texts.push(...rows.map((/** @type {{ text: string }} */ { text }) => text));
  assert.ok(
    texts.some((text) => text.includes(seal.key)),
    "the id of the key is no secret",
  );
  const key = contentKey(secrets.MEDIA_SEAL_SEED, seal.key);
  for (const secret of [key.toString("hex"), key.toString("base64"), key.toString("base64url")])
    assert.ok(!texts.some((text) => text.includes(secret)));
  for (const secret of Object.values(secrets)) assert.ok(!texts.some((t) => t.includes(secret)));
  const plain = await read(await lab.pass(sites.cloudfront.api, A, who));
  assert.equal(plain.passes[0].licence, null);
});
