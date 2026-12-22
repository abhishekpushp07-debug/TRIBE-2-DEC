// VD-624.07: the worker's part of a file beside a question, when something goes wrong: a store that is away, a worker that comes
// too late, a question that goes meanwhile, a clip that is too long.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { ticketFiles } from "../dist/src/media/ticket-files.js";
import { asWorker, clip, ffmpeg, one, openShop, seed } from "../dist/test/media/shop.js";

const { root, admin, pool, shop, store, logs } = await openShop("tickets", dbs);
const tx = asWorker(pool, "w");
const stop = new AbortController().signal;
/** One worker's line over this store, or over one that behaves in another way. @param {object} [other] */
const line = (other = {}) =>
  ticketFiles({ tx, store: { ...store, ...other }, root: shop.root, log: shop.log }, stop);

/** A question with one file that has arrived. @param {string} file @param {string} type */
async function sent(file, type) {
  const { owner } = await seed(admin);
  const ticket = `insert into app.tickets (channel_id, account_id, reason, language, due_at)
    select c.id, c.owner_id, 'OTHER', 'hi', now() from app.channels c where c.owner_id = $1 returning id`;
  const { id } = await one(admin, ticket, [owner]);
  const key = `m/${String(id)}/sent`;
  await store.put(key, file, type);
  const row = `insert into app.ticket_files (ticket_id, account_id, type, bytes, checksum, sent_key, state)
    values ($1, $2, $3, $4, $5, $6, 'checking') returning id`;
  const { length } = await readFile(file);
  const made = await one(admin, row, [id, owner, type, length, `${"A".repeat(43)}=`, key]);
  return { ticket: String(id), file: String(made.id), key };
}
/** @param {string} id */
const rowOf = (id) =>
  one(
    admin,
    "select state, reason, tries, sent_key, clean_key from app.ticket_files where id = $1",
    [id],
  );
/** Ends the lease of every file, as time would. */
const wait = () => admin.query("update app.ticket_files set lease_until = now() - interval '1 ms'");
/** @param {string} ticket */
const stored = async (ticket) => (await store.list(`m/${ticket}/`)).map(({ key }) => key);

const photo = `${root}/photo.png`;
await ffmpeg(`-f lavfi -i testsrc2=size=300x200 -frames:v 1 ${photo}`);

test("a store that is away costs four tries, each later than the one before; then the file is refused by name and leaves the store", async () => {
  const { ticket, file, key } = await sent(photo, "image/png");
  const away = line({ get: () => Promise.reject(new Error("away")) });
  const pause =
    "select round(extract(epoch from lease_until - now()))::integer as s from app.ticket_files where id = $1";
  /** @type {unknown[]} */
  const pauses = [];
  for (let n = 1; n <= 4; n++) {
    assert.equal(await away(), 0);
    pauses.push((await one(admin, pause, [file])).s);
    assert.equal(await away(), 500, "nobody takes it before its time");
    await wait();
  }
  assert.deepEqual(pauses.slice(0, 3), [30, 120, 480]);
  assert.equal((await rowOf(file)).state, "checking");
  assert.deepEqual(await stored(ticket), [key]);
  assert.equal(await away(), 0);
  const { state, reason, sent_key: left } = await rowOf(file);
  assert.deepEqual([state, reason, left], ["refused", "CONVERSION_FAILED", null]);
  assert.deepEqual(await stored(ticket), []);
  assert.equal(logs.filter((l) => l.includes("ticket_file_failed")).length, 4);
});

test("a worker that comes too late changes nothing and leaves the sent file to the one that has the lease", async () => {
  const { ticket, file } = await sent(photo, "image/png");
  /** @type {PromiseWithResolvers<void>} */
  const ended = Promise.withResolvers();
  /** @type {Promise<number> | undefined} */
  let second;
  const first = line({
    put: async (/** @type {[string, string, string]} */ ...args) => {
      await wait();
      // The second worker has the lease and reads the sent file only after the first one has ended.
      const get = (/** @type {[string, string]} */ ...from) =>
        ended.promise.then(() => store.get(...from));
      second = line({ get })();
      while (Number((await rowOf(file)).tries) < 2) await new Promise((ok) => setImmediate(ok));
      await store.put(...args);
    },
  });
  await first();
  ended.resolve();
  assert.equal(await second, 0);
  const { state, clean_key: clean, tries } = await rowOf(file);
  assert.deepEqual([state, tries], ["ready", 2]);
  assert.deepEqual(await stored(ticket), [clean]);
});

test("a question that goes while its file is drawn leaves nothing in the store", async () => {
  const { ticket, key } = await sent(photo, "image/png");
  const put = async (/** @type {[string, string, string]} */ ...args) => {
    await store.remove(key);
    await admin.query("delete from app.tickets where id = $1", [ticket]);
    await store.put(...args);
  };
  await line({ put })();
  assert.deepEqual(await stored(ticket), []);
});

test("a clip of two minutes is taken, one that is longer is refused by name", async () => {
  const small = { size: "160x120", rate: "5", sound: null };
  const long = await clip(`${root}/long.mp4`, { ...small, seconds: 122 });
  const most = await clip(`${root}/most.mp4`, { ...small, seconds: 120 });
  const [a, b] = [await sent(long, "video/mp4"), await sent(most, "video/mp4")];
  await line()();
  await line()();
  const { state, reason } = await rowOf(a.file);
  assert.deepEqual([state, reason], ["refused", "TOO_LONG"]);
  assert.equal((await rowOf(b.file)).state, "ready");
});
