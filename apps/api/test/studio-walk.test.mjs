// VD-612 and VD-613: who may read how a drama is walked, what its wall does and where its viewers come from.
import assert from "node:assert/strict";
import { test } from "node:test";
import { api, creator, drama } from "../../../db/test/beacon-lab.ts";
import {
  ask,
  admin,
  newAccount,
  newDrama,
  read,
  refusal,
  uuid,
} from "../../../db/test/drama-lab.ts";

const PAGES = ["walk", "interest?days=7", "sources"];
const page = (/** @type {string} */ name, id = drama.id) =>
  `GET /api/v1/me/studio/dramas/${String(id)}/${name}`;

test("only who may read the numbers of a drama gets a page; everyone else hears the same as for a drama that is not there", async () => {
  const stranger = await newAccount();
  const left = await newAccount();
  await admin.query("update app.sessions set revoked_at = now() where account_id = $1", [left.id]);
  const theirs = await newDrama(stranger.id);
  for (const name of PAGES) {
    const mine = await ask(api, page(name), { who: creator });
    assert.equal(mine.status, 200, name);
    assert.equal(mine.headers.get("cache-control"), "no-store");
    assert.ok(Date.now() - Date.parse((await read(mine)).as_of) < 3_600_000 * 24 * 4);
    assert.deepEqual(await refusal(await ask(api, page(name))), [401, "NOT_AUTHENTICATED"]);
    assert.deepEqual(await refusal(await ask(api, page(name), { who: left })), [
      401,
      "SESSION_EXPIRED",
    ]);
    const others = [page(name, theirs.id), page(name, uuid()), page(name, "x")];
    for (const line of others)
      assert.deepEqual(await refusal(await ask(api, line, { who: creator })), [404, "NOT_FOUND"]);
    assert.deepEqual(await refusal(await ask(api, page(name), { who: stranger })), [
      404,
      "NOT_FOUND",
    ]);
  }
});

test("a week, a number of days or an episode that cannot be is a wrong field", async () => {
  const wrong = [
    "walk?week=2026-12-22",
    "walk?week=2026-13-01",
    "walk?week=last",
    "walk?week=2026-12-21&week=2026-12-14",
    "interest",
    "interest?days=8",
    "interest?days=7&days=28",
    "sources?week=x",
    "sources?episode=0",
    "sources?episode=1.5",
  ];
  for (const name of wrong)
    assert.deepEqual(
      await refusal(await ask(api, page(name), { who: creator })),
      [400, "VALIDATION_FAILED"],
      name,
    );
});
