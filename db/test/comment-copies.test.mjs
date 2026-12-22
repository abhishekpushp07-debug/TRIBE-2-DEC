// VD-516.04, VD-516.13: the same text by many hands, and a filter that breaks.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { after, before, test } from "node:test";
import { crowd, lines, many, send, tally, verdicts } from "./comment-crowd.ts";
import { items, stage, word } from "./social-world.ts";

/** @typedef {import("./comment-crowd.ts").Line} Line */
/** @type {import("./social-world.ts").World} */
let w;
/** @type {import("./social-world.ts").Named} */
let creator;
let ep = "";
before(async () => {
  ({ w, creator, ep } = await stage("cmcopies", "app.comments"));
});
after(async () => {
  await w.close();
});
/** @param {Line[]} said */
const shown = async (said) => tally(await verdicts(w, said)).shown ?? 0;

/** One text under each of a hundred episodes, from twenty accounts in turn. @param {string[]} episodes @param {string} text */
async function pasted(episodes, text) {
  const people = await crowd(w, 20);
  return episodes.map((episode, n) => {
    const who = people[n % 20];
    assert.ok(who);
    return { who, episode, id: randomUUID(), text };
  });
}

test("one text from twenty accounts under a hundred episodes is held after the third, a cheer from a thousand people never", async () => {
  /** @type {string[]} */
  const episodes = [];
  while (episodes.length < 100) episodes.push(...(await w.drama(creator, 5)).episodes);
  const spam = "Dosto main ghar se kaam karke khush hoon tum bhi karo";
  const slowly = await pasted(episodes, spam);
  for (const line of slowly) await send(w, [line]);
  assert.equal(await shown(slowly), 3, "one after the other");
  const at_once = await pasted(episodes, `${spam} aaj hi`);
  await send(w, at_once, 20);
  const passed = await shown(at_once);
  console.log(JSON.stringify({ evidence: "VD-516.04", slowly: 97, at_once: 100 - passed }));
  assert.ok(passed <= 3, "twenty at one moment");
  const cheers = (await crowd(w, 1000)).flatMap((who) =>
    ["❤️", "nice"].map((text) => ({ who, episode: ep, id: randomUUID(), text })),
  );
  await send(w, cheers);
  assert.equal(await shown(cheers), 2000, "a heart and a nice from a thousand people");
});

const DEFINED = `select pg_get_functiondef(p.oid) as def from pg_proc p where p.oid::regproc::text = 'app.held_word'`;
/** The filter's function as it is, and one of the same name that only fails. */
async function filter() {
  /** @type {import("pg").QueryResult<{ def: string }>} */
  const { rows } = await w.admin.query(DEFINED);
  const [one] = rows;
  assert.ok(one && rows.length === 1);
  const fails = "AS $function$ begin raise exception 'the filter is down'; end $function$";
  const broken = one.def.replace(/AS \$function\$.*\$function\$/su, () => fails);
  return { whole: one.def, broken: broken.replace(/LANGUAGE \w+/u, "LANGUAGE plpgsql") };
}
/** @param {number} length @param {string} words */
const calls = async (length, words) =>
  lines(
    await crowd(w, length / 10),
    ep,
    many(length, (n) => `line ${String(n)} ${words}`),
  );

test("while the filter is broken for a minute every comment waits, and none is lost", async () => {
  const before = await calls(20, "while it is calm");
  const during = await calls(360, "in the storm");
  const later = await calls(20, "when it is over");
  await send(w, before);
  const { whole, broken } = await filter();
  const began = Date.now();
  await w.admin.query(broken);
  for (let n = 12; n <= during.length; n += 12) {
    await send(w, during.slice(n - 12, n));
    await sleep(Math.max(0, began + (n * 60_000) / during.length - Date.now()));
  }
  const seconds = Math.round((Date.now() - began) / 1000);
  await w.admin.query(whole);
  await send(w, later);
  const all = tally(await verdicts(w, [...before, ...during, ...later]));
  console.log(JSON.stringify({ evidence: "VD-516.13", seconds, posted: 400, ...all }));
  assert.ok(seconds >= 60);
  assert.deepEqual(all, { shown: 40, UNCHECKED: 360 });
  assert.equal(await shown(during), 0);
  const waiting = await w.call("GET /api/v1/creator/comments?word=storm", creator);
  assert.equal(items(waiting.body).length, 30, "the creator can let them through");
  assert.equal(word(waiting.body, "items", 0, "reason"), "UNCHECKED");
});
