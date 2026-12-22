// VD-401.11 (plan 07): a page of a list asked for with words that are no part of it. The controller runs in this process, so that
// its store of finished answers can be looked at.
import assert from "node:assert/strict";
import { once } from "node:events";
import { after, mock, test } from "node:test";
import express from "express";
import { FeedApp } from "../../../db/test/feed-app.ts";
import { closeDb, db } from "../dist/src/db.js";
import { Snapshots } from "../dist/src/drama/edge.js";
import { FeedController } from "../dist/src/drama/feed/feed.js";

/** @param {Record<string, string>} env */
async function here({ DATABASE_URL }) {
  db(DATABASE_URL);
  const [web, pages] = [express(), new FeedController()];
  web.get("/api/v1/public/feed", (req, res) => pages.page(req, res));
  const server = web.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  const stop = async () => {
    server.closeAllConnections();
    server.close();
    await closeDb();
  };
  return { url: `http://127.0.0.1:${address.port}`, stop };
}
const asked = mock.method(Snapshots.prototype, "get");
const app = await FeedApp.open("wrong_words", here, () => Promise.resolve(0));
after(() => app.close());

/** All that went to the database, but for the news of changed dramas, which the process reads every few seconds by itself. */
const statements = () => app.line.sent("") - app.line.sent("outbox_events");
/** How many answers the store holds, how often it was asked, and the statements. */
const now = () => {
  /** @type {unknown} */
  const store = asked.mock.calls[0]?.this;
  assert.ok(store instanceof Snapshots);
  return [store.size, asked.mock.callCount(), statements()];
};

const WRONG = [
  "",
  "language=xx",
  "language=HI",
  "language=te&language=ta",
  "language[a]=te",
  "language=te&genre=love",
  "language=te&genre=",
  "language=te&list=all",
  "language=te&list=fresh&genre=crime",
  "language=te&version=0",
  "language=te&version=1.5",
  "language=te&version=01",
  "language=te&version=9999999999",
  "language=te&version=1&page=0",
  "language=te&version=1&page=51",
  "language=te&page=2",
];
/** Pages of a language with an extra word that nobody has asked for before. @param {number} count */
const extra = (count) =>
  Array.from({ length: count }, () => {
    const [value = "", name = ""] = crypto.randomUUID().split("-");
    return `language=te&x${name}=${value}`;
  });

test("VD-401.11 an unknown word, language or genre is refused 10,000 times before the store and the database", async () => {
  for (const language of ["te", "hi"])
    assert.equal((await app.page(`language=${language}`)).status, 200);
  const before = now();
  assert.deepEqual(before.slice(0, 2), [2, 2]);
  /** @param {string[]} queries */
  const refused = async (queries) => {
    const answers = await Promise.all(queries.map((query) => app.page(query)));
    for (const [i, { status, body }] of answers.entries())
      assert.deepEqual([status, body.code], [400, "VALIDATION_FAILED"], queries[i]);
  };
  await refused(WRONG);
  for (let done = 0; done < 10_000; done += 250) await refused(extra(250));
  assert.deepEqual(now(), before);
  await app.page("language=ta");
  assert.deepEqual(now().slice(0, 2), [3, 3], "a new page would have been seen");
  assert.ok(statements() > Number(before[2]));
});
