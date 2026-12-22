// VD-302 and VD-305: free plays, and what still plays while the database or the edge is away.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import {
  viewer,
  dramaA,
  dramaB,
  sites,
  pass,
  grant,
  granted,
  minutes,
  number,
  code,
  PLAY,
  signed,
  tokenEnv,
} from "../../../db/test/play-lab.ts";
import { get } from "../../../db/test/edge-lab.ts";
import { openLine } from "../../../db/test/cut-lab.ts";
import {
  KEY,
  links,
  adminOf,
  admin,
  newAccount,
  ask,
  boot,
  wait,
  ms,
  read,
  built,
} from "../../../db/test/drama-lab.ts";

// An API that has given two passes and then lost its database.
const line = await openLine(links.app_user);
const away = await boot({ ...sites.cloudfront.env, ...tokenEnv, DATABASE_URL: line.url });
const { who, body } = await granted({ api: away }, dramaA.id);
const phone = await signed(who);
const single = await newAccount();
await grant(single, dramaA.id, dramaA.episodes[6].id, new Date(Date.now() + 60_000));
const short = await read(await pass(away, dramaA.id, single));
await line.cut();
/** @type {(text: unknown, drama?: string) => Promise<Response>} */
const renew = (text, drama = String(dramaA.id)) =>
  ask(away, `POST /api/v1/dramas/${drama}/pass/renew`, { body: { renew: text } });

test("database away: no pass is given from nothing, and the refusal is quick and says when to come back", async () => {
  const guest = await read(await ask(sites.cloudfront.api, "POST /api/v1/viewer/ticket"));
  const guestCall = () =>
    ask(away, `POST /api/v1/dramas/${String(dramaA.id)}/pass`, { ticket: guest.ticket });
  /** @type {[string, string, () => Promise<Response>][]} */
  const callers = [
    ["a guest", "PLAYBACK_UNAVAILABLE", guestCall],
    ["a holder", "DB_UNAVAILABLE", () => pass(away, dramaA.id, who)],
    ["a holder with a signed token", "PLAYBACK_UNAVAILABLE", () => pass(away, dramaA.id, phone)],
  ];
  /** @type {number[]} */
  const took = [];
  for (let i = 0; i < 500; i++) {
    const caller = callers[i % 3];
    assert.ok(caller);
    const [name, want, call] = caller;
    const from = performance.now();
    const refused = await call();
    took.push(Math.round(performance.now() - from));
    const said = await read(refused);
    assert.deepEqual([refused.status, said.code, said.passes], [503, want, undefined], name);
    assert.ok(Number(refused.headers.get("retry-after")) > 0, name);
  }
  const [p95 = 0, worst = 0] = [475, 499].map((at) => took.toSorted((a, b) => a - b)[at]);
  console.log(JSON.stringify({ evidence: "VD-303.07", calls: took.length, p95, worst }));
  assert.ok(p95 < 200, `95 of 100 calls within ${p95} ms`);
});

test("database away: a running pass renews from its own signature, with its number and the end of its grant", async () => {
  const r = await renew(body.renew);
  assert.equal(r.status, 200);
  assert.match(String(r.headers.get("cache-control")), /no-store/u);
  const [one] = (await read(r)).passes;
  assert.equal(number(one), number(body.passes[0]), "the same number, so a block still holds");
  assert.equal((await get(one, `${String(dramaA.episodes[5].package)}/master.m3u8`)).status, 200);
  const life = minutes(one.expires_at);
  assert.ok(life > minutes(body.passes[0].expires_at) && life <= 90, `${life} minutes`);
  const [late] = (await read(await renew(short.renew))).passes;
  assert.equal(
    ms(late.expires_at) - ms(late.access_until),
    600_000,
    "the end of the grant still counts",
  );
  assert.equal((await get(late, "master.m3u8")).status, 200);
});

test("database away: a changed, borrowed or ended renewal opens nothing", async () => {
  const { ticketDesk } = await built("apps/api/dist/src/drama/watch/ticket.js");
  const text = String(body.renew);
  // The proof of a sealed text is 23 characters long; as many of two bytes each are no proof and no fault of the server.
  const head = text.slice(0, text.indexOf("."));
  for (const bad of [`${text}A`, `A${text.slice(1)}`, `${head}.${"é".repeat(23)}`, null])
    assert.equal((await renew(bad)).status, 401);
  assert.equal((await renew(text, String(dramaB.id))).status, 401);
  const past = Math.floor(Date.now() / 1000) - 1;
  const over = ticketDesk(KEY).seal("pass", {
    drama: dramaA.id,
    number: "a".repeat(16),
    hard: past,
    open: [["", null]],
  });
  assert.equal((await renew(over)).status, 503, "after 90 minutes only the database can say yes");
  assert.equal((await renew(ticketDesk(KEY).seal("other", { drama: dramaA.id }))).status, 401);
});

test("connections that die in the middle of a statement end no process: 503, and the next call works", async (t) => {
  const api = await boot({ ...sites.cloudfront.env });
  const { ticket } = await read(await fetch(`${api.url}/api/v1/viewer/ticket`, { method: "POST" }));
  const call = () =>
    fetch(`${api.url}/api/v1/dramas/${String(dramaA.id)}/pass`, {
      method: "POST",
      headers: { "x-viewer-ticket": ticket },
    });
  const lock = await adminOf();
  t.after(() => lock.end());
  await lock.query("begin");
  await lock.query("lock table app.pass_blocks in access exclusive mode");
  const waiting = Array.from({ length: 5 }, call);
  await wait(300);
  await admin.query(
    "select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and usename = 'app_user' and wait_event_type = 'Lock'",
  );
  assert.deepEqual(
    (await Promise.all(waiting)).map((r) => r.status),
    [503, 503, 503, 503, 503],
  );
  await lock.query("rollback");
  assert.equal(await code(await call()), "NOT_AUTHENTICATED");
  assert.equal(api.proc.exitCode, null);
});

test("a free play has the same text in every process, opens one package only, and costs the edge one read per file", async () => {
  for (const [name, { env, edge }] of Object.entries(sites)) {
    const [one, two] = dramaB.episodes;
    const script = `const p = require(process.argv[1]); p.openPlay(process.env); process.stdout.write(JSON.stringify([p.freePlay(process.argv[2], { package: process.argv[3], playlist: null }, "U"), p.freePlay(process.argv[2], { package: process.argv[3], playlist: null }, "UA16")]));`;
    const other = () =>
      execFileSync(process.execPath, ["-e", script, PLAY, dramaB.id, one.package], {
        env: { ...process.env, ...env },
        encoding: "utf8",
      });
    const a = other();
    assert.equal(a, other(), name);
    const [play, grown] = JSON.parse(a);
    assert.equal(grown, null, "a UA16 drama has no public address");
    const hours = (ms(play.expires_at) - Date.now()) / 3_600_000;
    assert.ok(hours >= 48 && hours <= 72, `${name} ${hours} hours`);
    assert.deepEqual(
      [play.file, play.spare],
      ["master.m3u8", null],
      "a plain name, and room for a second base address",
    );
    const before = edge.stats.reads;
    const answers = await Promise.all(Array.from({ length: 50 }, () => get(play, play.file)));
    assert.ok(
      answers.every((x) => x.status === 200),
      name,
    );
    assert.equal(edge.stats.reads - before, 1, "50 callers at once, one read of the store");
    const next = { base: play.base.replace(one.package, two.package), query: play.query };
    assert.equal((await get(next, play.file)).status, 403, `${name} next package`);
  }
});

test("no edge: the pass says so and free plays are empty; a bad setting stops the boot by name only", async () => {
  const off = await boot({ EDGE_SUPPLIER: "" });
  await grant(viewer, dramaB.id);
  const r = await pass(off, dramaB.id, viewer);
  assert.deepEqual([r.status, await code(r)], [503, "PLAYBACK_UNAVAILABLE"]);
  await off.stop();
  const good = sites.cloudfront.env;
  const secret = "not-a-key-0123456789";
  const ec = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  }).privateKey;
  /** @type {[string, string][]} */
  const wrong = [
    ["EDGE_SIGNING_KEY", secret],
    ["EDGE_SIGNING_KEY", ec],
    ["EDGE_KEY_ID", ""],
    ["EDGE_BASE_URL", "http://plain.edge.example"],
    ["EDGE_SUPPLIER", "nobody-we-know"],
  ];
  for (const [key, value] of wrong) {
    const api = await boot({ ...good, [key]: value });
    assert.equal(await api.exited, 1, key);
    const out = api.logs.join("\n");
    assert.match(out, new RegExp(`Invalid ${key}`, "u"));
    for (const line of value.split("\n").filter(Boolean)) assert.ok(!out.includes(line), key);
  }
});
