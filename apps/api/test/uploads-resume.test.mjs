// VD-203: a phone that dies in the middle of part 7 of 20 carries on from part 7. The client is a real process, really killed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { after, test } from "node:test";
import * as testdb from "../../../db/testdb.mjs";
import { PART, cut, send, studio } from "../dist/test/studio.js";

const world = await studio("upresume", testdb);
after(() => world.close());

// Each part is 8 MiB of its own number. Part 7 stops half way and hangs, as a phone without a network does.
const PHONE = `
  const http = require("node:http");
  process.stdin.once("data", async (text) => {
    for (const { number, url, headers } of JSON.parse(text)) await new Promise((done) => {
      const req = http.request(url, { method: "PUT", headers }, (res) => res.resume().on("end", done));
      const body = Buffer.alloc(Number(headers["content-length"]), number);
      if (number < 7) return req.end(body);
      req.write(body.subarray(0, body.length / 2), () => console.log("half"));
    });
  });`;

test("VD-203 an upload killed at part 7 of 20 resumes from part 7", async (t) => {
  const file = Buffer.concat([
    ...Array.from({ length: 19 }, (_, i) => Buffer.alloc(PART, i + 1)),
    Buffer.alloc(1000, 20),
  ]);
  const upload = await world.begin(file);
  const { who, id } = upload;
  const all = Array.from({ length: 20 }, (_, i) => i + 1);
  const grants = await world.grants(upload, file);
  const phone = spawn(process.execPath, ["-e", PHONE], { stdio: ["pipe", "pipe", "inherit"] });
  t.after(() => phone.kill("SIGKILL"));
  phone.stdin.write(JSON.stringify(grants));
  await once(phone.stdout, "data");
  phone.kill("SIGKILL");
  await once(phone, "exit");

  const seen = await world.call(who, `GET uploads/${id}`);
  assert.deepEqual(seen.body.present, [1, 2, 3, 4, 5, 6]);
  const rest = await world.grants(upload, file);
  assert.deepEqual(
    rest.map((grant) => grant.number),
    all.slice(6),
  );
  const pieces = cut(file);
  const sent = await Promise.all(
    rest.map((grant) => send(grant, pieces[grant.number - 1] ?? Buffer.alloc(0))),
  );
  assert.deepEqual(
    sent,
    rest.map(() => 200),
  );
  const done = await world.call(who, `POST uploads/${id}/finish`);
  assert.deepEqual([done.status, done.body.state], [200, "queued"]);
});
