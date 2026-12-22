// VD-117.03 (plan 07): whatever a second account or a guest asks for, no answer of the API holds the account behind it.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { after, test } from "node:test";
import { World } from "../../../db/test/social-world.ts";

/** @typedef {import("../../../db/test/social-world.ts").Named} Named */
/** @type {readonly import("../dist/src/drama/shared.js").Operation[]} */
const OPERATIONS = createRequire(import.meta.url)("../dist/src/openapi.js").OPERATIONS;

const w = await World.open("others", "app.grants");
after(() => w.close());

/** One call with a key of its own. @param {string} route @param {import("../../../db/test/social-world.ts").Person | null} who @param {object} [body] */
async function send(route, who, body) {
  const [method = "GET", path = ""] = route.split(" ");
  /** @type {Record<string, string>} */
  const headers = {
    "idempotency-key": randomUUID(),
    ...(who && { authorization: `Bearer ${who.token}` }),
    ...(body && { "content-type": "application/json" }),
  };
  const answer = await fetch(w.api.url + path, {
    method: method.toUpperCase(),
    headers,
    ...(body && { body: JSON.stringify(body) }),
  });
  return { status: answer.status, text: await answer.text() };
}

/** Everything of one account: every id its rows have, its handle, and the codes and links it gave out. @param {Named} who */
async function worldOf(who) {
  const { rows } = await w.admin.query(`select c.table_name as name, c.column_name as holder
    from information_schema.columns c join information_schema.columns i using (table_schema, table_name)
    where table_schema = 'app' and i.column_name = 'id' and i.data_type = 'uuid' and c.data_type = 'uuid'
      and c.column_name in ('account_id', 'owner_id', 'viewer_id', 'reporter_id', 'author_id')`);
  const ids = new Set([who.id]);
  for (const { name, holder } of rows) {
    const own = `select id from app.${String(name)} where ${String(holder)} = $1`;
    for (const { id } of (await w.admin.query(own, [who.id])).rows) ids.add(String(id));
  }
  const codes = await w.admin.query("select code from app.playlists where owner_id = $1", [who.id]);
  return { ids: [...ids], handle: who.handle, code: String(codes.rows[0]?.code) };
}

/** Somebody who made and did a little of everything others can see. */
async function someone() {
  const who = await w.named();
  const drama = await w.drama(who, 7);
  const [first = ""] = drama.episodes;
  const list = randomUUID();
  /** @type {[string, object?][]} */
  const steps = [
    [`POST /api/v1/episodes/${first}/comments`, { id: randomUUID(), text: "Well made" }],
    [`PUT /api/v1/me/playlists/${list}`, { title: "Evenings", visibility: "public" }],
    [`PUT /api/v1/me/playlists/${list}/items/${drama.id}`, {}],
    [`PUT /api/v1/me/channels/${drama.channel}/follow`, {}],
    [`PUT /api/v1/me/episodes/${first}/like`],
    [`PUT /api/v1/creator/posts/${randomUUID()}`, { text: "Soon" }],
    ["POST /api/v1/public/reports", { kind: "drama", id: drama.id, category: "spam" }],
  ];
  for (const [route, body] of steps) {
    const made = await send(route, who, body);
    assert.ok(made.status < 300, `${route} ${made.status} ${made.text}`);
  }
  await w.admin.query(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', 'x')",
    [who.id, drama.id],
  );
  return { who, world: await worldOf(who) };
}

/** Every address a path of the contract has in that world. @param {string} path @param {Awaited<ReturnType<typeof worldOf>>} world */
function addresses(path, { ids, handle, code }) {
  const rest = path
    .replace("{handle}", handle)
    .replace("{code}", code)
    .replace("{language}", "hi")
    .replace("{mark}", "like")
    .replace(/\{(?:tool|link)\}/u, "heart");
  return rest.includes("{") ? ids.map((id) => rest.replaceAll(/\{\w+\}/gu, id)) : [rest];
}

const second = await w.named();

/** A read is asked by a guest and by a second account; a command, which may end its caller's session, by an account of its own. @param {string} method */
const callersOf = async (method) => (method === "get" ? [null, second] : [await w.person()]);

test("VD-117.03 no route answers a second account or a guest with another account's id", async () => {
  const { who, world } = await someone();
  assert.ok(world.ids.length > 15, `${world.ids.length} things to ask for`);
  const own = await send("GET /api/v1/me", who);
  assert.ok(own.text.includes(who.id), "the search finds an id that is there");
  const routes = OPERATIONS.filter((o) => o.requestBody === undefined).flatMap(({ method, path }) =>
    addresses(path, world).map((address) => ({ method, line: `${method} ${address}` })),
  );
  assert.ok(routes.length > 800, `${routes.length} addresses`);
  /** @type {string[]} */
  const told = [];
  for (const { method, line } of routes)
    for (const caller of await callersOf(method)) {
      const { status, text } = await send(line, caller);
      assert.ok(status < 500 || status === 503, `${line} ${status}`);
      if (text.includes(who.id)) told.push(line);
    }
  assert.deepEqual(told, []);
});
