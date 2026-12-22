// VD-118.07 (plan 07): the word before a pause reaches the creator: in the inbox, as the contract names it, and on the phone by day.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { ALERT_OPERATIONS } from "../../apps/api/dist/src/drama/social/alert-routes.js";
import { tellQuiet } from "../../apps/worker/dist/src/quiet.js";
import { urls } from "../testdb.mjs";
import { india, Phones, supplier } from "./social-phones.ts";

/** @type {Phones} */
let p;
/** @type {pg.Pool} */
let worker;
before(async () => {
  p = await Phones.open("quietword");
  worker = new pg.Pool({ connectionString: urls(p.w.name).app_worker, max: 1 });
});
after(async () => {
  await worker.end();
  await p.w.close();
});

test("VD-118.07 the word before a pause stands in the inbox and rings once, by day, on its creator's phone alone", async () => {
  const { id, episodes } = await p.story();
  const phone = await p.phone(p.creator);
  await p.fan([id]);
  const aged = "update app.releases set released_at = now() - interval '28 days'";
  await p.w.admin.query(aged);
  assert.equal(await tellQuiet(worker, "test-worker"), 1);

  const { text } = await p.w.call("GET /api/v1/me/inbox", p.creator);
  /** @type {{ items: { kind: string, drama_id: string, note: string }[] }} */
  const { items } = JSON.parse(text);
  assert.partialDeepStrictEqual(items, [{ kind: "quiet", drama_id: id }]);
  assert.match(String(items[0]?.note), /^\d{4}-\d\d-\d\d$/u);
  const contract = ALERT_OPERATIONS.find(({ operationId }) => operationId === "myInbox");
  assert.match(JSON.stringify(contract), /"enum":\[[^\]]*"quiet"/u);

  const { sent, send } = supplier();
  await p.run(send, india(1, "02:00"));
  assert.deepEqual(sent, [], "nobody is woken for it");
  for (const time of ["12:00", "14:00"]) await p.run(send, india(1, time));
  assert.equal(sent.length, 1);
  const data = { kind: "quiet", drama_id: id, episode_id: episodes.at(-1) };
  assert.partialDeepStrictEqual(sent[0], { device: phone.id, data });
});
