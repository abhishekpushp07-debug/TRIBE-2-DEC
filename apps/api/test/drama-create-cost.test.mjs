// VD-101.05 (plan 07): what making a drama costs the database, and what a refused or an empty request leaves behind.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, key, openApi } from "../../../db/test/drama-api.ts";
import { wire } from "../../../db/test/wire.ts";
import { startApi } from "../dist/test/harness.js";

const DRAMAS = "/api/v1/dramas";
const body = { title: "Rang", language: "hi" };
/** @type {import("../../../db/test/wire.ts").Wire} */
let line;
let url = "";
const { s, call, close } = await openApi("drama_cost", async (env) => {
  line = await wire(env.DATABASE_URL ?? "", "");
  const api = await startApi({ ...env, DATABASE_URL: line.url });
  ({ url } = api);
  return api;
});
after(async () => {
  await close();
  line.close();
});

test("VD-101.05 a drama is made in five round trips to the database", async (t) => {
  const { account: as } = await creator(s, call);
  // Who asks is looked up in one more, for every signed-in call alike.
  const sent = () => line.sent() - line.sent("session_actor");
  // The process reads its own news every three seconds on the same line: the fewest of nine are the trips of one call.
  const trips = [];
  for (let i = 0; i < 9; i += 1) {
    const before = sent();
    const made = await call(`POST ${DRAMAS}`, { as, key: key(), body });
    assert.equal(made.status, 201, made.text);
    trips.push(sent() - before);
  }
  const [least = 0] = trips.toSorted((a, b) => a - b);
  t.diagnostic(`${least} round trips`);
  assert.ok(least >= 3 && least <= 5, `${least} round trips`);
});

test("VD-101.05 a creator without a channel is told so, and neither a receipt nor a drama is left", async () => {
  const as = await s.account();
  const refused = await call(`POST ${DRAMAS}`, { as, key: key(), body });
  assert.deepEqual([refused.status, refused.body.code], [409, "CHANNEL_REQUIRED"]);
  const left = await s.seed(
    `select (select count(*)::int from app.idempotency_keys where actor_id = $1) as n,
       (select count(*)::int from app.dramas where owner_id = $1) as number`,
    [as.id],
  );
  assert.deepEqual([only(left).n, only(left).number], [0, 0]);
});

test("VD-101.05 an empty body is a wrong request, whatever it calls itself", async () => {
  const { account: as } = await creator(s, call);
  /** @type {Record<string, RequestInit>} */
  const empty = {
    "no body": {},
    "an empty text": { body: "" },
    "empty JSON": { body: "", headers: { "content-type": "application/json" } },
    "an empty object": { body: "{}", headers: { "content-type": "application/json" } },
  };
  for (const [what, sent] of Object.entries(empty)) {
    const headers = new Headers(sent.headers);
    headers.set("authorization", `Bearer ${as.token}`);
    headers.set("idempotency-key", key());
    const answer = await fetch(url + DRAMAS, { ...sent, method: "POST", headers });
    /** @type {{ code: string }} */
    const { code } = await answer.json();
    assert.deepEqual([answer.status, code], [400, "VALIDATION_FAILED"], what);
  }
  assert.equal((await s.seed("select id from app.dramas where owner_id = $1", [as.id])).length, 0);
});
