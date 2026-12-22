// VD-208.09, VD-208.14: what the inspection noted reaches the creator beside the state of the upload, and nobody else.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as testdb from "../../../db/testdb.mjs";
import { film, studio } from "../dist/test/studio.js";

const world = await studio("upnotes", testdb);
after(() => world.close());

test("VD-208 a creator reads the warnings of the inspection with their seconds, a stranger reads nothing", async () => {
  const { who, id } = await world.begin(film);
  const read = async () => (await world.call(who, `GET uploads/${id}`)).body;
  assert.equal((await read()).notes, undefined, "nothing was noted yet");
  const notes = ["SOUND_ENDS 45.2", "BLACK 3 15", "SAME_FILE 3"];
  await world.admin.query("update app.media_assets set notes = $2 where id = $1", [id, notes]);
  assert.deepEqual((await read()).notes, notes);
  const stranger = await world.call(await world.person(), `GET uploads/${id}`);
  assert.equal(stranger.status, 404);
});
