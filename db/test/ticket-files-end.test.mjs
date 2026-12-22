// VD-624.07: files of a question stay as long as the question, and not a day longer.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { clearOrphans } from "../../apps/worker/dist/src/media/orphans.js";
import { mediaStand } from "./media-stand.ts";
import { shift } from "./safety-worker.ts";
import { asker, photo } from "./ticket-files-kit.ts";

const stand = await mediaStand("ticket_ends");
const { db, store, root, close } = stand;
after(close);

test("the daily search for lost files leaves a question's files alone; whoever leaves takes the own files along", async () => {
  const picture = await photo(root);
  const [me, other] = [await asker(stand), await asker(stand)];
  for (const { add, looked } of [me, other])
    assert.equal((await looked(await add(picture, "image/jpeg")))?.state, "ready");
  const lost = `m/${randomUUID()}/${randomUUID()}`;
  await store.put(lost, `${root}/photo.jpg`, "image/jpeg");
  const swept = await clearOrphans(db.workers, store, new Date(Date.now() + 3 * 86_400_000));
  assert.deepEqual(swept, { found: 1, removed: 1 });
  assert.equal((await store.list(lost)).length, 0);
  assert.equal((await store.list(`m/${me.ticket}`)).length, 1);

  await db.as(me.me.id, "select app.delete_account(gen_random_uuid()::text)");
  await shift(db, 15).round({ remove: (prefix) => store.remove(prefix) });
  assert.deepEqual(await store.list(`m/${me.ticket}`), []);
  assert.equal((await store.list(`m/${other.ticket}`)).length, 1);
  for (const from of ["id from app.tickets", "ticket_id from app.ticket_lines"])
    assert.deepEqual(await db.admin(`select ${from}`), [
      from.startsWith("id") ? { id: other.ticket } : { ticket_id: other.ticket },
    ]);
  assert.deepEqual(await db.admin("select ticket_id from app.ticket_files"), [
    { ticket_id: other.ticket },
  ]);
});
