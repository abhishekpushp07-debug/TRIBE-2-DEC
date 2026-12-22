// VD-624.07: a creator who adds a file to a question as a phone does, and a photo that knows where it was taken.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { send } from "../../apps/api/dist/test/studio.js";
import { ffmpeg } from "../../apps/worker/dist/test/media/files.js";
import { type Answer, type Row, rowsOf } from "./safety-kit.ts";
import { type Creator, creator } from "./ticket-kit.ts";

/** One latitude, planted in every file, and what else must not survive. */
export const PLACE = "28.6139";
export const TRACES = [PLACE, "77.2090", "Redmi", "classes.dex"];
/** A photo with its maker and place, and a program behind the end of the picture. */
export async function photo(root: string): Promise<Buffer> {
  await ffmpeg(`-f lavfi -i testsrc2=size=1200x900 -frames:v 1 ${root}/photo.jpg`);
  const plain = await readFile(`${root}/photo.jpg`);
  const exif = Buffer.from(`\xff\xe1\0\0Exif\0\0Make Redmi GPS ${PLACE} 77.2090`, "latin1");
  exif.writeUInt16BE(exif.length - 2, 2);
  const tail = Buffer.from("PK\x03\x04 classes.dex");
  return Buffer.concat([plain.subarray(0, 2), exif, plain.subarray(2), tail]);
}

const isHeaders = (value: unknown): value is Record<string, string> =>
  typeof value === "object" && value !== null;
/** Puts bytes at the address that a start gave; the store's status. */
export async function sendTo({ url, headers }: Row, body: Buffer): Promise<number> {
  assert.ok(typeof url === "string" && isHeaders(headers));
  return await send({ url, headers }, body);
}

export interface Asker {
  me: Creator;
  ticket: string;
  /** The path of the question's files. */
  files: string;
  start: (body: Buffer, type: string, more?: object) => Promise<Answer>;
  /** The whole way of one file up to the worker; its id. */
  add: (body: Buffer, type: string) => Promise<string>;
  /** Waits until the worker has looked at a file; what its creator then sees. */
  looked: (id: string) => Promise<Row | undefined>;
}
/** A creator with one open question. */
export async function asker(world: Parameters<typeof creator>[0]): Promise<Asker> {
  const { call } = world;
  const me = await creator(world);
  const ticket = String((await me.ask()).body.id);
  const files = `/me/studio/tickets/${ticket}/files`;
  const start: Asker["start"] = (body, type, more = {}) => {
    const checksum = createHash("sha256").update(body).digest("base64");
    return call(`POST ${files}`, { type, bytes: body.length, checksum, ...more }, me);
  };
  const add: Asker["add"] = async (body, type) => {
    const made = await start(body, type);
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.equal(await sendTo(made.body, body), 200);
    const id = String(made.body.id);
    const done = await call(`POST ${files}/${id}/finish`, {}, me);
    assert.deepEqual([done.status, done.body], [200, { id, state: "checking" }]);
    return id;
  };
  const looked: Asker["looked"] = async (id) => {
    const end = Date.now() + 60_000;
    for (;;) {
      const seen = (await call(`GET /me/studio/tickets/${ticket}`, null, me)).body;
      const file = rowsOf(seen.files).find((f) => f.id === id);
      if (file?.state !== "checking") return file;
      assert.ok(Date.now() < end, "nobody looked at the file for a minute");
      await pause(100);
    }
  };
  return { me, ticket, files, start, add, looked };
}
