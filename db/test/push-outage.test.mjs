// VD-520.07: while the push service is down alerts wait; they are sent once after it, and what came too late is dropped and counted.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Clock, crowd, enter, later, premiere, taken } from "./push-lab.ts";
import { india, Phones } from "./social-phones.ts";

/** @type {Phones} */
let p;
before(async () => {
  p = await Phones.open("pushoutage", "app.push_sends");
});
after(async () => {
  await p.w.close();
});
const days = "select coalesce(sum(sent), 0) n from app.push_days";

test("10 minutes without the service and 10,000 alerts: all are sent once within 10 minutes after it", async () => {
  await p.clear();
  const { id } = await p.story();
  await crowd(p, 10_000, ["Asia/Kolkata", [id]]);
  const clock = new Clock(p, india(1, "12:00"));
  const back = later(clock.now, 10);
  let refused = 0;
  clock.supplier = (messages) => {
    if (clock.now >= back) return taken();
    refused += messages.length;
    return null;
  };
  const episode = await p.release(id, clock.now);
  await clock.to(new Date(back.getTime() - 1));
  assert.ok(refused >= 10_000, `every alert was tried: ${refused}`);
  assert.deepEqual(clock.sent, []);
  await clock.to(later(back, 10));
  assert.equal(clock.sent.length, 10_000);
  assert.equal(new Set(clock.sent.map(({ device }) => device)).size, 10_000, "each once");
  assert.deepEqual(new Set(clock.sent.map(({ tag }) => tag)), new Set([`release:${episode}`]));
  await clock.to(india(1, "22:00"));
  assert.equal(clock.sent.length, 10_000);
  assert.equal(await p.w.count("select count(*) n from app.push_sends"), 0);
  assert.equal(await p.w.count(days), 10_000);
});

const dropped = (/** @type {string} */ day) =>
  p.w.count("select coalesce(sum(dropped), 0) n from app.push_days where day = $1", [day]);
/** The service is down from now to a moment. @param {Clock} clock @param {Date} end */
async function down(clock, end) {
  clock.supplier = () => null;
  await clock.to(end);
  clock.supplier = taken;
}

test("an alert past its useful time is dropped and counted, not sent late", async () => {
  await p.clear();
  const { id } = await p.story();
  const clock = new Clock(p, india(2, "12:00"));
  const start = later(clock.now, 5);
  const { id: episode } = await premiere(p, (await p.story()).id, start);
  const asked = await crowd(p, 40, ["Asia/Kolkata", []]);
  const fans = await crowd(p, 60, ["Asia/Kolkata", [id]]);
  for (const who of asked)
    await enter(p, who, [{ kind: "premiere", episode, at: clock.now, due: start }]);
  await p.release(id, clock.now);
  await down(clock, later(clock.now, 10));
  await clock.to(later(clock.now, 10));
  assert.equal(clock.sent.length, fans.length, "the release is still news, the reminder is not");
  assert.ok(clock.sent.every(({ data }) => data.kind === "episode"));
  assert.equal(await dropped("2027-03-02"), asked.length);

  const old = await p.release(id, india(3, "12:00"));
  clock.now = india(4, "11:50"); // a worker that was off till then finds the service down
  await down(clock, india(4, "23:05"));
  await clock.to(india(5, "12:00"));
  const late = clock.sent.filter(({ tag }) => tag.includes(old));
  assert.deepEqual(late, [], "in the second morning it is no news");
  assert.equal(await dropped("2027-03-05"), fans.length);
});
