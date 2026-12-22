// VD-809.05 (plan 07): whether the next episode starts by itself is kept with the account, so a second phone knows it too.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { openApi } from "../../../db/test/drama-api.ts";
import { member, startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("autoplay", startApi);
after(close);
const ROUTE = "/api/v1/me/player";
const at = (/** @type {number} */ minutes) => new Date(Date.now() + minutes * 60_000).toISOString();
/** One phone of the account with this name. @param {import("node:crypto").UUID} name */
async function phone(name) {
  const { token, accountId: id } = await member(s.api, name);
  const as = { id, token };
  /** @param {object} [body] */
  const ask = async (body) => {
    const answer = await call(`${body ? "PUT" : "GET"} ${ROUTE}`, body ? { as, body } : { as });
    return { status: answer.status, body: JSON.parse(answer.text) };
  };
  return { id, ask };
}

test("VD-809.05 off on one phone is off on the second one; another account starts with on", async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  const [first, second, other] = [await phone(a), await phone(a), await phone(b)];
  assert.deepEqual((await first.ask()).body, { autoplay: true, chosen_at: null });
  const off = at(-10);
  const said = await first.ask({ autoplay: false, chosen_at: off });
  assert.deepEqual([said.status, said.body], [200, { autoplay: false, chosen_at: off }]);
  assert.deepEqual((await second.ask()).body, { autoplay: false, chosen_at: off });
  assert.deepEqual((await other.ask()).body, { autoplay: true, chosen_at: null });
  assert.equal(
    (await s.as({ id: other.id, token: "" }, "select * from app.player_choices")).length,
    0,
  );
  assert.equal((await s.as(null, "select * from app.player_choices")).length, 0);
});

test("VD-809.05 the newest tap stands, whichever phone brings it last; a fast clock holds nothing up", async () => {
  const name = randomUUID();
  const [first, second] = [await phone(name), await phone(name)];
  await first.ask({ autoplay: false, chosen_at: at(-10) });
  const late = await second.ask({ autoplay: true, chosen_at: at(-20) });
  assert.equal(
    late.body.autoplay,
    false,
    "an older tap that comes late is answered with what stands",
  );
  assert.equal((await second.ask({ autoplay: true, chosen_at: at(600) })).body.autoplay, true);
  await new Promise((done) => setTimeout(done, 20));
  assert.equal((await first.ask({ autoplay: false, chosen_at: at(0) })).body.autoplay, false);
});

test("VD-809.05 a wrong word names its field, nobody without a live session has a choice, and it is erased with the account", async () => {
  const one = await phone(randomUUID());
  for (const [body, path] of /** @type {const} */ ([
    [{ autoplay: "off", chosen_at: at(0) }, "autoplay"],
    [{ autoplay: false, chosen_at: "yesterday" }, "chosen_at"],
    [{ autoplay: false }, "chosen_at"],
    [{ autoplay: false, chosen_at: at(0), speed: 2 }, "(root)"],
  ])) {
    const { status, body: said } = await one.ask(body);
    assert.deepEqual([status, said.code, said.issues[0].path], [400, "VALIDATION_FAILED", path]);
  }
  assert.equal((await call(`GET ${ROUTE}`)).status, 401);
  const body = { autoplay: false, chosen_at: at(0) };
  assert.equal((await call(`PUT ${ROUTE}`, { body })).status, 401);
  assert.equal((await one.ask(body)).status, 200);
  const [erase] = await s.seed("select app.erase_text('player_choices', $1) as word", [one.id]);
  await s.seed(erase?.word ?? "");
  assert.deepEqual((await one.ask()).body, { autoplay: true, chosen_at: null });
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [one.id]);
  assert.equal((await one.ask()).body.code, "SESSION_EXPIRED");
  assert.equal((await one.ask(body)).body.code, "SESSION_EXPIRED");
});
