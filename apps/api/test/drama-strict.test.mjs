// Ruling 22: an ended phone may read for up to five seconds more, but a creator's command changes what others see, so the row of its
// session is asked first. This API never hears of ended sessions, so nothing but that question can refuse here.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import contract from "../../../packages/contracts/openapi.json" with { type: "json" };
import { freshHandle, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const CREATORS = /^\/api\/v1\/(?:creator|dramas|uploads|me\/channel)(?:\/|$)/u;
const VIEWERS = ["/api/v1/dramas/{id}/pass", "/api/v1/dramas/{id}/pass/renew"];
/** Every command of a creator that the contract knows, each on things that do not exist. */
const commands = Object.entries(contract.paths)
  .filter(([path]) => CREATORS.test(path) && !VIEWERS.includes(path))
  .flatMap(([path, ways]) =>
    Object.keys(ways)
      .filter((way) => way !== "get")
      .map((way) => `${way.toUpperCase()} ${path.replaceAll(/\{\w+\}/gu, () => randomUUID())}`),
  );

/** @type {Awaited<ReturnType<typeof openApi>>} */
let api;
before(async () => {
  api = await openApi("strict", startApi);
  await api.s.seed("revoke execute on function app.ended_sessions(integer) from public, app_user");
});
after(() => api.close());

/** A phone with its access token, the bearer that the process checks in memory. */
async function phone() {
  const account = await api.s.account();
  const { text } = await api.call("POST /api/v1/auth/refresh", { as: account });
  return { ...account, token: String(JSON.parse(text).accessToken) };
}
/** @param {{ id: string }} account */
const end = ({ id }) =>
  api.s.seed("update app.sessions set revoked_at = now() where account_id = $1", [id]);

test("every command of a creator refuses an ended phone at once, whatever it says", async () => {
  const lost = await phone();
  await end(lost);
  assert.ok(commands.length > 25, String(commands.length));
  const shouted = `POST /API/V1/Dramas/${randomUUID()}/release`;
  for (const route of [...commands, shouted]) {
    const call = { as: lost, key: key(), match: 1, body: { made: "up" } };
    const { status, body } = await api.call(route, call);
    assert.deepEqual([status, body.code], [401, "SESSION_EXPIRED"], route);
  }
  assert.equal(
    (await api.call("GET /api/v1/me", { as: lost })).status,
    200,
    "reads wait for the list",
  );
});

test("a live phone goes on, and nobody else is asked for a session's row", async () => {
  const live = await phone();
  const body = { handle: freshHandle(), name: "Rang Manch", bio: "Short plays" };
  const made = await api.call("POST /api/v1/me/channel", { as: live, key: key(), body });
  assert.equal(made.status, 201, made.text);
  const guest = await api.call("POST /api/v1/dramas", { key: key(), body: {} });
  assert.deepEqual([guest.status, guest.body.code], [401, "NOT_AUTHENTICATED"]);
});
