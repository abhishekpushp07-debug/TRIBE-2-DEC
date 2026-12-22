// VD-512.09: an old link says why its drama is away, and a stranger who tries addresses learns nothing about drafts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { calm, startApi } from "../dist/test/harness.js";
import { creator, draft, mover, openApi, released } from "../../../db/test/drama-api.ts";

const { s, call, close } = await openApi("gonelinks", startApi);
after(close);
const maker = await creator(s, call);
const { account: as } = maker;
const page = (/** @type {string} */ id) => `/api/v1/public/dramas/${id}`;

/** Dramas nobody ever saw: drafts, bare, with episodes, with a planned one, held and released while held. @param {number} count */
async function unseen(count) {
  const [bare, full, held] = [
    await draft(call, as),
    await draft(call, as, 6),
    await draft(call, as, 1),
  ];
  await s.asWorker("update app.dramas set held = true where id = $1", [held.id]);
  await mover(call, as, held.id)("release");
  const rest = await s.as(
    as,
    `insert into app.dramas (channel_id, owner_id, title, language)
       select $1, $2, 'Hidden plan ' || n, 'hi' from generate_series(1, $3::int) n returning id`,
    [maker.channel.id, as.id, count - 3],
  );
  return [bare.id, full.id, held.id, ...rest.map(({ id }) => id)];
}
const median = (/** @type {number[]} */ times) => times.toSorted((a, b) => a - b)[500] ?? 0;

test("VD-512.09 1,000 unknown and 1,000 never released dramas give the same 404 in the same time", async (t) => {
  const never = await unseen(1_000);
  const unknown = never.map(() => randomUUID());
  await call(`GET ${page(randomUUID())}`);
  /** @type {{ texts: Set<string>, heads: Set<string>, times: number[] }[]} */
  const seen = [never, unknown].map(() => ({ texts: new Set(), heads: new Set(), times: [] }));
  const ask = async (/** @type {number} */ kind, /** @type {string} */ id) => {
    const start = performance.now();
    const answer = await call(`GET ${page(id)}`);
    seen[kind]?.times.push(performance.now() - start);
    assert.equal(answer.status, 404);
    seen[kind]?.texts.add(answer.text);
    seen[kind]?.heads.add([...answer.headers.keys()].join());
  };
  for (const [i, id] of never.entries()) {
    // Each goes first as often as the other, so nothing that warms up helps only one.
    /** @type {[number, string][]} */
    const pair = [
      [0, id],
      [1, unknown[i] ?? ""],
    ];
    for (const [kind, one] of i % 2 === 0 ? pair : pair.reverse()) await ask(kind, one);
  }
  const [drafts, nothing] = seen;
  assert.ok(drafts && nothing);
  assert.deepEqual([drafts.times.length, nothing.times.length], [1_000, 1_000]);
  assert.deepEqual([...drafts.texts], [...nothing.texts]);
  assert.equal(drafts.texts.size, 1);
  assert.deepEqual([...drafts.heads], [...nothing.heads]);
  const [a, b] = [median(drafts.times), median(nothing.times)];
  t.diagnostic(
    `p50: never released ${a.toFixed(2)} ms, unknown ${b.toFixed(2)} ms, load ${String(loadavg()[0]?.toFixed(2))}`,
  );
  if (calm(t)) assert.ok(Math.abs(a - b) < 5);
});

test("VD-512.09 an old link answers 410 with one of the fixed reasons, and no title, cover or creator", async () => {
  /** What was done to it, and the word its page says. @type {[string, (id: string, channel: string) => Promise<unknown>][]} */
  const away = [
    [
      "creator",
      (_, channel) =>
        s.asWorker("update app.channels set state = 'closed' where id = $1", [channel]),
    ],
    ["rules", (id) => s.asWorker("update app.dramas set state = 'removed' where id = $1", [id])],
    [
      "legal",
      (id) =>
        s.asWorker("update app.dramas set state = 'removed', by_law = true where id = $1", [id]),
    ],
  ];
  for (const [reason, leave] of away) {
    const owner = await creator(s, call);
    const { id } = await released(s, call, [owner.account, 6]);
    await s.seed(
      `with m as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
         values ($2, $1, 'cover', 1, '{x}', 'k/' || gen_random_uuid(), 'ready', repeat('a', 64), replace(gen_random_uuid()::text, '-', ''), repeat('b', 64),
           '{"v":1,"card":"face-of-rang.jpg"}') returning id)
       update app.dramas set cover_id = m.id from m where dramas.id = $1`,
      [id, owner.account.id],
    );
    const shown = await call(`GET ${page(id)}`);
    const words = ["Rang", owner.handle, owner.channel.id, "face-of-rang.jpg"];
    for (const word of words) assert.ok(shown.text.includes(word), `${word} is on the page`);
    await leave(id, owner.channel.id);
    const [link] = await s.seed("select code from app.share_codes where drama_id = $1 limit 1", [
      id,
    ]);
    const links = [page(id), `${page(id)}/episodes`, `/api/v1/public/s/${link?.code ?? ""}`];
    for (const path of links) await gone(path, [reason, words]);
  }
});

/** Waits until the copy in the process is dropped, then reads the answer. @param {string} path @param {[string, string[]]} expected */
async function gone(path, [reason, words]) {
  const end = performance.now() + 5_000;
  let answer = await call(`GET ${path}`);
  while (answer.status === 200 && performance.now() < end) {
    await new Promise((done) => setTimeout(done, 100));
    answer = await call(`GET ${path}`);
  }
  assert.deepEqual([answer.status, answer.body.code, answer.body.reason], [410, "GONE", reason]);
  for (const word of [...words, as.id]) assert.ok(!answer.text.includes(word), word);
}
