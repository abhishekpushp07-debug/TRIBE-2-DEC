// VD-109, VD-205: a draft that its creator deletes leaves nothing in the store: no master, no open upload, no package, no cover.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { test } from "node:test";
import { openStore } from "../../../packages/store/dist/src/index.js";
import { front } from "../../../packages/store/dist/test/front.js";
import { admin, uuid } from "../../../db/test/drama-lab.ts";
import { stepped } from "../../../db/test/purge-lab.ts";
import * as events from "../dist/src/drama-events.js";

/** Every kind of file one drama can have in the store. @param {string} drama */
const filesOf = (drama) => [
  `m/${drama}/${uuid()}`,
  `m/${drama}/${uuid()}`,
  `p/${drama}/${"a".repeat(32)}/master.m3u8`,
  `p/${drama}/${"a".repeat(32)}/360/000.m4s`,
  `p/${drama}/${"b".repeat(32)}/master.m3u8`,
  `c/${drama}/${"c".repeat(32)}/720.jpg`,
];

test("VD-109, VD-205 a deleted draft leaves nothing in the store, its neighbour everything, and a store that is away loses nothing", async (t) => {
  const door = await front();
  t.after(door.close);
  const folder = await mkdtemp("/tmp/deleted-");
  t.after(() => rm(folder, { recursive: true }));
  const store = openStore(door.env);
  assert.ok(store);
  const [gone, stays] = [uuid(), uuid()];
  await writeFile(`${folder}/file`, "x");
  for (const key of [...filesOf(gone), ...filesOf(stays)])
    await store.put(key, `${folder}/file`, "video/mp4");
  const open = `m/${gone}/${uuid()}`;
  await store.open(open, "video/mp4");
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  await admin.query(
    "insert into app.outbox_events (topic, op_key, subject_id) values ('drama.deleted', $1, $2)",
    [`drama.deleted:${gone}`, gone],
  );
  const { outbox, clock } = stepped(events.dramaHandlers(store), { batch: 5, maxAttempts: 2 });
  const back = door.plant(() => true, "<Error><Code>SlowDown</Code></Error>");
  for (let turn = 0; turn < 4; turn += 1) {
    const [job] = await outbox.claim();
    assert.equal(await outbox.process(job), "retry", "it is never given up");
    clock.advance(90_000);
  }
  back();
  const [job] = await outbox.claim();
  assert.equal(await outbox.process(job), "done");
  for (const root of ["m", "p", "c"]) {
    assert.deepEqual(await store.list(`${root}/${gone}/`), [], root);
    const kept = filesOf(stays).filter((key) => key.startsWith(root)).length;
    assert.equal((await store.list(`${root}/${stays}/`)).length, kept, `the neighbour's ${root}`);
  }
  assert.deepEqual(await store.openUploads(`m/${gone}/`), []);
});

test("without a store nothing was ever stored, and the event is done", async () => {
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  const id = uuid();
  await admin.query(
    "insert into app.outbox_events (topic, op_key, subject_id) values ('drama.deleted', $1, $2)",
    [`drama.deleted:${id}`, id],
  );
  const { outbox } = stepped(events.dramaHandlers(null), { batch: 5, maxAttempts: 2 });
  const [job] = await outbox.claim();
  assert.equal(await outbox.process(job), "done");
});
