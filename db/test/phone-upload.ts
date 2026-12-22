// How a phone sends a picture: its address from the API, the bytes to a store that is strict about every signature, the end.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { openStore } from "@tribe/store";
import { front } from "@tribe/store/dist/test/front.js";
import { at, type Person, word, type World } from "./social-world.ts";

export interface Upload {
  id: string;
  bytes: Buffer;
  /** What arrived is laid here too, where the picture worker of a test looks for it. */
  folder: string;
}
export interface Door {
  /** The settings of the store, for the API. */
  env: Record<string, string>;
  send: (w: World, who: Person, upload: Upload) => Promise<void>;
  close: () => void;
}
const KEY = "select object_key from app.media_assets where id = $1";

export async function openDoor(): Promise<Door> {
  const door = await front();
  const store = openStore(door.env);
  return {
    env: door.env,
    send: async (w, who, { id, bytes, folder }) => {
      const checksum = createHash("sha256").update(bytes).digest("base64");
      const body = { parts: [{ number: 1, checksum }] };
      const granted = await w.call(`POST /api/v1/uploads/${id}/parts`, who, body);
      assert.equal(granted.status, 200, granted.text);
      const given = Object.entries(at(granted.body, "parts", 0, "headers") ?? {});
      const headers = given.filter(([name]) => name !== "content-length");
      const init = { method: "PUT", headers, body: new Uint8Array(bytes) };
      const put = await fetch(word(granted.body, "parts", 0, "url"), init);
      assert.equal(put.status, 200, await put.text());
      const done = await w.call(`POST /api/v1/uploads/${id}/finish`, who, {});
      assert.equal(at(done.body, "state"), "queued", done.text);
      const { rows } = await w.admin.query<{ object_key: string }>(KEY, [id]);
      const key = rows[0]?.object_key ?? "";
      await mkdir(dirname(join(folder, key)), { recursive: true });
      await store?.get(key, join(folder, key));
    },
    close: door.close,
  };
}
