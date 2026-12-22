// VD-303.07: the database stops while phones ask for passes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dramaA, granted, pass, signed, sites, tokenEnv } from "../../../db/test/play-lab.ts";
import { openLine } from "../../../db/test/cut-lab.ts";
import { played } from "../../../db/test/pass-lab.ts";
import { places } from "../../../db/test/pass-phone.ts";
import { boot, links, read, rowOf } from "../../../db/test/drama-lab.ts";
import { calm } from "../dist/test/harness.js";

const CALLS = 500;

test("VD-303.07 the database stops in the middle of 500 pass calls: each one after it is refused within 200 ms, says when to come back and gives nothing", async (t) => {
  const line = await openLine(links.app_user);
  const api = await boot({ ...sites.cloudfront.env, ...tokenEnv, DATABASE_URL: line.url });
  const people = [];
  for (let i = 0; i < 10; i++) people.push(await signed((await granted({ api }, dramaA.id)).who));
  const noted = "select count(*)::int as n from app.passes";
  const before = (await rowOf(noted)).n;

  /** @type {{ from: number, took: number, status: number, wait: number, body: any }[]} */
  const answers = [];
  let next = 0;
  let stopped = Infinity;
  const phone = async () => {
    while (next < CALLS) {
      const mine = next++;
      if (mine === CALLS / 2) {
        await line.cut();
        stopped = performance.now();
      }
      const from = performance.now();
      const r = await pass(api, dramaA.id, people[mine % people.length]);
      const took = performance.now() - from;
      const wait = Number(r.headers.get("retry-after"));
      answers.push({ from, took, status: r.status, wait, body: await read(r) });
    }
  };
  await Promise.all(people.map(phone));

  assert.equal(answers.length, CALLS);
  const given = answers.filter((a) => a.status === 200);
  const refused = answers.filter((a) => a.status === 503);
  assert.equal(given.length + refused.length, CALLS, "a pass or a clean refusal, nothing else");
  assert.ok(given.length >= 200, `${given.length} passes before the stop`);
  const after = answers.filter((a) => a.from > stopped);
  assert.ok(after.length >= 200, `${after.length} calls after the stop`);
  assert.ok(after.every((a) => a.status === 503));
  for (const { body, wait } of refused)
    assert.deepEqual([body.passes, body.code, wait > 0], [undefined, "PLAYBACK_UNAVAILABLE", true]);
  assert.ok((await rowOf(noted)).n - before >= given.length, "no pass goes out without its note");
  assert.equal(await played(places(given[0]?.body).get(6)), 200, "the pass in hand plays on");
  const worst = Math.max(...after.map((a) => a.took));
  if (calm(t)) assert.ok(worst < 200, `the slowest refusal took ${Math.round(worst)} ms`);
});
