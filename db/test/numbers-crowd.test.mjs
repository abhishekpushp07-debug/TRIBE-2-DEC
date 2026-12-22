// VD-509.09: however many readers a hit has, a refill of its counts costs the database one query.
import assert from "node:assert/strict";
import { once } from "node:events";
import { Agent, get } from "node:http";
import { after, before, test } from "node:test";
import { counting, crowd, story, times } from "./numbers-lab.ts";
import { World } from "./social-world.ts";
import { wire } from "./wire.ts";
import { urls } from "../testdb.mjs";

/** @type {World} */
let w;
before(async () => {
  w = await World.open("numberscrowd", "app.count_deltas");
});
after(async () => {
  await w.close();
});

test("VD-509.09 10,000 readers of a hit's counts at once, and no copy yet: one query", async (t) => {
  const { id, episodes } = await story(w, 5);
  await crowd(w, { target: id, kind: "like", size: 7 });
  await counting.foldCounts(w.work);
  // In this database a query may take a minute, so that every reader stands in line before the one query ends.
  await w.admin.query(`alter role app_user in database ${w.name} set statement_timeout = '60s'`);
  const line = await wire(urls(w.name).app_user, "target_counts");
  const api = await w.twin({ DATABASE_URL: line.url, DB_QUERY_TIMEOUT_MS: "60000" });
  const agent = new Agent({ maxSockets: 10_000, keepAlive: true });
  t.after(async () => {
    agent.destroy();
    await api.stop();
    line.close();
  });
  const address = `${api.url}/api/v1/public/counts?ids=${[id, ...episodes].join(",")}`;
  /** @type {Promise<unknown>[]} */
  const asked = [];
  const ask = async () => {
    const sent = get(address, { agent });
    asked.push(once(sent, "finish"));
    /** @type {import("node:http").IncomingMessage[]} */
    const [answer] = await once(sent, "response");
    assert.equal(answer?.statusCode, 200);
    return Buffer.concat(await answer.toArray()).toString();
  };
  await w.admin.query("begin");
  await w.admin.query("lock table app.target_counts in access exclusive mode");
  const readers = [];
  for (let n = 0; n < 10_000; n += 500) {
    readers.push(...times(500, ask));
    await new Promise((done) => setTimeout(done, 20));
  }
  await Promise.all(asked);
  // What is asked after all of them is answered after all of them were read.
  for (let n = 0; n < 5; n += 1) await w.call(`GET ${api.url}/api/health`);
  await w.admin.query("commit");
  const answers = new Set(await Promise.all(readers));
  assert.equal(readers.length, 10_000);
  assert.equal(answers.size, 1, "all read the same");
  assert.match([...answers].join(""), /"likes":7/u);
  assert.equal(line.sent(), 1, "one query for all of them");
});
