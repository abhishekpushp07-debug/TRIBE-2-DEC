// VD-301 to VD-305 and VD-321: signed play addresses, checked by a local edge that refuses the way the suppliers do.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { connect, createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import pg from "pg";
import * as fixtures from "@tribe/fixtures";
import { adminClient, cloneDb, urls } from "../../../db/testdb.mjs";
import { freePort, startApi } from "../dist/test/harness.js";

const DOUBLE = new URL("../../../scripts/drama/edge-double.ts", import.meta.url);
const PLAY = new URL("../dist/src/drama/playback/play.js", import.meta.url);
const FILES = ["master.m3u8", "360/index.m3u8", "360/init.mp4", "360/000.m4s", "card.jpg", "captions/hi.vtt"];
const HOUR = 3600;
const TICKETS = randomBytes(32).toString("hex");
const run = promisify(execFile);
const rsa = () => generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } }).privateKey;

let d, admin, user, folder, creator, viewer, stranger, dramaA, dramaB;
/** One API process and one edge for each supplier. */
const sites = {};

async function put(drama) {
  for (const e of drama.episodes) {
    for (const name of FILES) {
      const file = join(folder, "p", drama.id, e.package, name);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, `${e.package}:${name}`);
    }
  }
}
before(async () => {
  assert.ok(existsSync(DOUBLE), "the edge double exists");
  d = await cloneDb("play");
  admin = await adminClient(d.name);
  user = new pg.Pool({ connectionString: urls(d.name).app_user, max: 2 });
  folder = await mkdtemp(join(tmpdir(), "edge-"));
  [creator, viewer, stranger] = [await fixtures.seedAccount(user), await fixtures.seedAccount(user), await fixtures.seedAccount(user)];
  dramaA = await fixtures.seedDrama(admin, creator.id, { released: 8, drafts: 1 });
  dramaB = await fixtures.seedDrama(admin, creator.id, { released: 6 });
  await put(dramaA);
  await put(dramaB);
  const { startEdge } = await import(DOUBLE);
  for (const supplier of ["cloudfront", "bunny"]) {
    const port = await freePort();
    const env = { EDGE_SUPPLIER: supplier, EDGE_BASE_URL: `http://127.0.0.1:${port}`, EDGE_KEY_ID: "K2TESTKEY", EDGE_SIGNING_KEY: supplier === "bunny" ? "a-zone-key-for-tests" : rsa() };
    const edge = await startEdge(env, folder);
    const api = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", VIEWER_TICKET_KEYS: TICKETS, ...env });
    sites[supplier] = { env, edge, api };
  }
});
after(async () => {
  for (const s of Object.values(sites)) { await s.api.stop(); await s.edge.close(); }
  await user?.end();
  await admin?.end();
  await d?.drop();
  if (folder) await rm(folder, { recursive: true });
});

const pass = (api, drama, who, query = "") =>
  fetch(`${api.url}/api/v1/dramas/${drama}/pass${query}`, { method: "POST", headers: who ? { authorization: `Bearer ${who.token}` } : {} });
const grant = async (who, drama, episode = null, until = null) =>
  (await admin.query("insert into app.grants (account_id, drama_id, episode_id, source, source_key, valid_until) values ($1, $2, $3, 'promo', gen_random_uuid()::text, $4) returning id", [who.id, drama, episode, until])).rows[0].id;
const get = async (signed, path, query = signed.query) => {
  const r = await fetch(`${signed.base}${path}${query ? `?${query}` : ""}`);
  return { status: r.status, text: await r.text() };
};
const code = async (r) => (await r.json()).code;
/** A viewer with one fresh whole-drama grant and the pass it gives. */
async function granted(site, drama, until = null) {
  const who = await fixtures.seedAccount(user);
  const id = await grant(who, drama, null, until);
  const r = await pass(site.api, drama, who);
  assert.equal(r.status, 200);
  return { who, id, body: await r.json() };
}

test("a pass opens every kind of file of its own drama and nothing of another, at both suppliers", async () => {
  for (const [name, site] of Object.entries(sites)) {
    const { body } = await granted(site, dramaA.id);
    assert.equal(body.passes.length, 1, name);
    assert.deepEqual(body.episodes.map((e) => e.number), [1, 2, 3, 4, 5, 6, 7, 8]);
    const six = body.episodes.find((e) => e.number === 6);
    const signed = body.passes[six.pass];
    for (const file of [body.file, ...FILES]) {
      const answer = await get(signed, six.path + file);
      assert.equal(answer.status, 200, `${name} ${file}`);
      assert.equal(answer.text, `${dramaA.episodes[5].package}:${file}`);
    }
    // The same pass on drama B, cold and warm.
    const other = { base: signed.base.replace(dramaA.id, dramaB.id), query: signed.query };
    assert.notEqual(other.base, signed.base);
    const b = await granted(site, dramaB.id);
    for (const file of FILES) {
      const path = `${dramaB.episodes[5].package}/${file}`;
      assert.equal((await get(other, path)).status, 403, `${name} cold ${file}`);
      assert.equal((await get(b.body.passes[0], path)).status, 200);
      assert.equal((await get(other, path)).status, 403, `${name} warm ${file}`);
    }
  }
});

test("no pass, an expired pass and a changed pass are refused on every kind of file, cached or not", async () => {
  const { openEdge } = await import(new URL("edge.js", PLAY));
  for (const [name, site] of Object.entries(sites)) {
    const root = `p/${dramaA.id}/`;
    const pkg = dramaA.episodes[6].package;
    const now = Math.floor(Date.now() / 1000);
    const sign = openEdge(site.env);
    const good = sign(root, now + HOUR);
    const late = sign(root, now - 1);
    const bare = { base: `${site.env.EDGE_BASE_URL}/${root}`, query: "" };
    const longer = name === "bunny"
      ? { base: good.base.replace(String(now + HOUR), String(now + 2 * HOUR)), query: "" }
      : { base: good.base, query: good.query.replace(/Policy=[^&]+/u, sign(root, now + 2 * HOUR).query.match(/Policy=[^&]+/u)[0]) };
    for (const file of FILES) {
      for (const bad of [bare, late, longer]) assert.equal((await get(bad, `${pkg}/${file}`)).status, 403, `${name} cold ${file}`);
      assert.equal((await get(good, `${pkg}/${file}`)).status, 200, `${name} ${file}`);
      for (const bad of [bare, late, longer]) assert.equal((await get(bad, `${pkg}/${file}`)).status, 403, `${name} warm ${file}`);
    }
    assert.equal((await get(good, "../../etc/passwd")).status, 403);
  }
});

test("who gets a pass: only a live session with a live grant, or the owner", async () => {
  const { api } = sites.cloudfront;
  const none = await pass(api, dramaA.id, null);
  assert.deepEqual([none.status, await code(none)], [401, "NOT_AUTHENTICATED"]);
  await grant(viewer, dramaA.id);
  assert.equal((await pass(api, dramaA.id, viewer)).status, 200);
  const locked = await pass(api, dramaA.id, stranger);
  assert.equal(locked.status, 403);
  const body = await locked.text();
  assert.equal(JSON.parse(body).code, "EPISODE_LOCKED");
  for (const e of dramaA.episodes) assert.ok(!body.includes(e.package));
  const gone = await fixtures.seedAccount(user);
  await grant(gone, dramaA.id);
  await admin.query("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [gone.id]);
  const ended = await pass(api, dramaA.id, gone);
  assert.deepEqual([ended.status, await code(ended)], [401, "SESSION_EXPIRED"]);
  const hidden = await fixtures.seedDrama(admin, creator.id, { released: 6, state: "hidden" });
  await grant(viewer, hidden.id);
  for (const id of [hidden.id, "00000000-0000-4000-8000-000000000000", "x"]) assert.equal((await pass(api, id, viewer)).status, 404, id);
  const own = await (await pass(api, dramaA.id, creator)).json();
  assert.deepEqual(own.episodes.map((e) => e.number), [1, 2, 3, 4, 5, 6, 7, 8, 9], "the owner also sees the draft");
  const held = await fixtures.seedDrama(admin, creator.id, { released: 6 });
  await admin.query("update app.dramas set held = true where id = $1", [held.id]);
  assert.equal((await pass(api, held.id, creator)).status, 404, "a drama the platform holds plays for nobody");
});

test("a single-episode grant gives one pass per package, and it does not open the next episode", async () => {
  const site = sites.cloudfront;
  const who = await fixtures.seedAccount(user);
  await grant(who, dramaA.id, dramaA.episodes[5].id);
  await grant(who, dramaA.id, dramaA.episodes[7].id);
  const body = await (await pass(site.api, dramaA.id, who)).json();
  assert.deepEqual(body.episodes.map((e) => [e.number, e.pass]), [[6, 0], [8, 1]]);
  assert.equal(body.passes.length, 2);
  assert.equal((await get(body.passes[0], `${body.episodes[0].path}master.m3u8`)).status, 200);
  const seven = { base: body.passes[0].base.replace(dramaA.episodes[5].package, dramaA.episodes[6].package), query: body.passes[0].query };
  assert.equal((await get(seven, "master.m3u8")).status, 403);
  const from = await (await pass(site.api, dramaA.id, who, "?from=7")).json();
  assert.deepEqual(from.episodes.map((e) => e.number), [8]);
});

const minutes = (time) => (new Date(time) - Date.now()) / 60_000;
/** The number inside a pass, whichever way the supplier carries it. */
const number = (signed) => /[?&]v=([0-9a-f]{16})/u.exec(`?${signed.query}&${new URL(signed.base).pathname}`)?.[1];

test("a pass lives 30 minutes to 2 hours, is renewed well before its end, and never after a revoke", async () => {
  const site = sites.cloudfront;
  const { who, id, body } = await granted(site, dramaA.id);
  const left = minutes(body.passes[0].expires_at);
  assert.ok(left >= 30 && left <= 120, `${left} minutes`);
  assert.equal(body.passes[0].access_until, null, "this grant has no end");
  const part = minutes(body.renew_after) / left;
  assert.ok(part >= 0.39 && part <= 0.7, `renew at ${part} of its life`);
  assert.ok(left - minutes(body.renew_after) >= 30, "half an hour without the API stops nobody");
  await admin.query("update app.grants set revoked_at = now() where id = $1", [id]);
  const again = await pass(site.api, dramaA.id, who);
  assert.deepEqual([again.status, await code(again)], [403, "EPISODE_LOCKED"]);
  const two = await granted(site, dramaA.id);
  const second = await grant(two.who, dramaA.id);
  await admin.query("update app.grants set revoked_at = now() where id = $1", [two.id]);
  assert.equal((await pass(site.api, dramaA.id, two.who)).status, 200, "the other grant still holds");
  await admin.query("update app.grants set revoked_at = now() where id = $1", [second]);
  assert.equal((await pass(site.api, dramaA.id, two.who)).status, 403);
});

test("a grant that ends: the pass goes on 10 minutes for the open episode, says both times, and is not asked for again", async () => {
  const site = sites.cloudfront;
  const end = new Date(Date.now() + 5 * 60_000);
  const { who, id, body } = await granted(site, dramaA.id, end);
  const [one] = body.passes;
  assert.equal(Math.floor(new Date(one.access_until) / 1000), Math.floor(end / 1000));
  assert.equal(new Date(one.expires_at) - new Date(one.access_until), 600_000);
  assert.equal(body.renew_after, null, "50,000 phones do not come back at midnight");
  await admin.query("update app.grants set valid_until = now() where id = $1", [id]);
  assert.equal((await pass(site.api, dramaA.id, who)).status, 403);
});

test("every pass has its own number inside the signed part; dropped, changed or swapped it opens nothing", async () => {
  for (const [name, site] of Object.entries(sites)) {
    const { who, body } = await granted(site, dramaA.id);
    const [one] = body.passes;
    const [two] = (await (await pass(site.api, dramaA.id, who)).json()).passes;
    const path = `${dramaA.episodes[5].package}/master.m3u8`;
    assert.match(number(one), /^[0-9a-f]{16}$/u, name);
    assert.notEqual(number(one), number(two), name);
    assert.equal((await get(one, path)).status, 200, name);
    const with_ = (f) => ({ base: f(one.base), query: f(one.query) });
    for (const bad of [with_((x) => x.replace(/&?v=[0-9a-f]{16}/u, "")), with_((x) => x.replace(number(one), number(two))), with_((x) => x.replace(number(one), "0".repeat(16)))])
      assert.equal((await get(bad, path)).status, 403, name);
    const { rows } = await admin.query("select viewer_id, drama_id, ends_at from app.passes where number = $1", [number(one)]);
    assert.deepEqual([rows.length, rows[0].viewer_id, rows[0].drama_id], [1, who.id, dramaA.id]);
    assert.ok(rows[0].ends_at >= new Date(one.expires_at), "the record outlives the pass");
  }
  await assert.rejects(user.query("select * from app.passes"), { code: "42501" });
  await assert.rejects(user.query("insert into app.passes (day, number, viewer_id, drama_id, ends_at) values (current_date, repeat('a', 16), $1, $2, now())", [viewer.id, dramaA.id]), { code: "42501" });
});

test("a blocked viewer gets no new pass, for one drama or for all", async () => {
  const site = sites.cloudfront;
  const { who } = await granted(site, dramaA.id);
  await grant(who, dramaB.id);
  const block = (drama) => admin.query("insert into app.pass_blocks (viewer_id, drama_id, case_ref, reason) values ($1, $2, 'CASE-1', 'SHARED_PASS')", [who.id, drama]);
  await block(dramaA.id);
  const refused = await pass(site.api, dramaA.id, who);
  assert.deepEqual([refused.status, await code(refused)], [403, "FORBIDDEN"]);
  assert.equal((await pass(site.api, dramaB.id, who)).status, 200);
  await block(null);
  assert.equal((await pass(site.api, dramaB.id, who)).status, 403);
  await admin.query("update app.pass_blocks set until = now() where viewer_id = $1", [who.id]);
  assert.equal((await pass(site.api, dramaA.id, who)).status, 200);
  await assert.rejects(admin.query("insert into app.pass_blocks (viewer_id, reason) values ($1, 'SHARED_PASS')", [who.id]), { code: "23502" }, "no cut without a case");
});

test("a download pass ends at the earlier of 7 days and the end of the grant", async () => {
  const { api } = sites.cloudfront;
  const ends = async (until) => {
    const { who } = await granted(sites.cloudfront, dramaA.id, until);
    const [one] = (await (await pass(api, dramaA.id, who, "?download=1")).json()).passes;
    return new Date(one.expires_at);
  };
  const days = ((await ends(null)) - Date.now()) / 86_400_000;
  assert.ok(days > 6.99 && days <= 7, `${days} days`);
  const three = new Date(Date.now() + 3 * 86_400_000);
  assert.equal(Math.floor((await ends(three)) / 1000), Math.floor(three / 1000));
  assert.equal(await code(await pass(api, dramaA.id, stranger, "?download=1")), "EPISODE_LOCKED");
});

test("database away: no pass from nothing, but a running pass renews from its own signature, up to 90 minutes", async (t) => {
  const { ticketDesk } = await import(new URL("../watch/ticket.js", PLAY));
  const target = new URL(d.urls.app_user);
  const [host, port] = [target.hostname, Number(target.port || 5432)];
  const open = new Set();
  const proxy = createServer((a) => {
    const b = connect(port, host);
    for (const [from, to] of [[a, b], [b, a]]) { open.add(from); from.on("error", () => to.destroy()); from.on("close", () => { open.delete(from); to.destroy(); }); from.pipe(to); }
  });
  await new Promise((ok) => proxy.listen(0, "127.0.0.1", ok));
  t.after(() => { proxy.close(); for (const s of open) s.destroy(); });
  target.hostname = "127.0.0.1";
  target.port = String(proxy.address().port);
  const env = sites.cloudfront.env;
  const api = await startApi({ DATABASE_URL: target.href, API_ENABLE_TEST_PROBE: "0", VIEWER_TICKET_KEYS: TICKETS, ...env });
  t.after(() => api.stop());
  const site = { api };
  const { who, body } = await granted(site, dramaA.id);
  const single = await fixtures.seedAccount(user);
  await grant(single, dramaA.id, dramaA.episodes[6].id, new Date(Date.now() + 60_000));
  const short = await (await pass(api, dramaA.id, single)).json();
  await new Promise((ok) => { proxy.close(ok); for (const s of open) s.destroy(); });
  const guest = await (await fetch(`${sites.cloudfront.api.url}/api/v1/viewer/ticket`, { method: "POST" })).json();
  const from = performance.now();
  const refused = await fetch(`${api.url}/api/v1/dramas/${dramaA.id}/pass`, { method: "POST", headers: { "x-viewer-ticket": guest.ticket } });
  assert.deepEqual([refused.status, await code(refused)], [503, "PLAYBACK_UNAVAILABLE"]);
  assert.ok(Number(refused.headers.get("retry-after")) > 0);
  assert.ok((await pass(api, dramaA.id, who)).status >= 500, "with a session the lookup in front of this route fails first");
  console.log(JSON.stringify({ evidence: "VD-303.07", refused_ms: Math.round(performance.now() - from) }));
  const renew = (text, drama = dramaA.id) => fetch(`${api.url}/api/v1/dramas/${drama}/pass/renew`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ renew: text }) });
  const r = await renew(body.renew);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("cache-control"), /no-store/u);
  const [one] = (await r.json()).passes;
  assert.equal(number(one), number(body.passes[0]), "the same number, so a block still holds");
  assert.equal((await get(one, `${dramaA.episodes[5].package}/master.m3u8`)).status, 200);
  const life = minutes(one.expires_at);
  assert.ok(life > minutes(body.passes[0].expires_at) && life <= 90, `${life} minutes`);
  const [late] = (await (await renew(short.renew)).json()).passes;
  assert.equal(new Date(late.expires_at) - new Date(late.access_until), 600_000, "the end of the grant still counts");
  assert.equal((await get(late, "master.m3u8")).status, 200);
  assert.deepEqual([(await renew(body.renew, dramaB.id)).status, (await renew(`${body.renew}A`)).status, (await renew(`A${body.renew.slice(1)}`)).status, (await renew(null)).status], [401, 401, 401, 401]);
  const past = Math.floor(Date.now() / 1000) - 1;
  const over = ticketDesk(TICKETS).seal("pass", { drama: dramaA.id, number: "a".repeat(16), hard: past, open: [["", null]] });
  assert.equal((await renew(over)).status, 503, "after 90 minutes only the database can say yes");
  assert.equal((await renew(ticketDesk(TICKETS).seal("other", { drama: dramaA.id }))).status, 401);
});

test("connections that die in the middle of a statement end no process: 503, and the next call works", async (t) => {
  const api = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", VIEWER_TICKET_KEYS: TICKETS, ...sites.cloudfront.env });
  t.after(() => api.stop());
  const { ticket } = await (await fetch(`${api.url}/api/v1/viewer/ticket`, { method: "POST" })).json();
  const ask = () => fetch(`${api.url}/api/v1/dramas/${dramaA.id}/pass`, { method: "POST", headers: { "x-viewer-ticket": ticket } });
  const lock = await adminClient(d.name);
  t.after(() => lock.end());
  await lock.query("begin");
  await lock.query("lock table app.pass_blocks in access exclusive mode");
  const waiting = Array.from({ length: 5 }, ask);
  await new Promise((r) => setTimeout(r, 300));
  await admin.query("select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and usename = 'app_user' and wait_event_type = 'Lock'");
  assert.deepEqual((await Promise.all(waiting)).map((r) => r.status), [503, 503, 503, 503, 503]);
  await lock.query("rollback");
  assert.equal(await code(await ask()), "NOT_AUTHENTICATED");
  assert.equal(api.proc.exitCode, null);
});

test("a free play has the same text in every process, opens one package only, and costs the edge one read per file", async () => {
  for (const [name, { env, edge }] of Object.entries(sites)) {
    const [one, two] = dramaB.episodes;
    const script = `const p = require(process.argv[1]); p.openPlay(process.env); process.stdout.write(JSON.stringify([p.freePlay(process.argv[2], process.argv[3], "U"), p.freePlay(process.argv[2], process.argv[3], "UA16")]));`;
    const ask = async () => (await run(process.execPath, ["-e", script, PLAY.pathname, dramaB.id, one.package], { env: { ...process.env, ...env } })).stdout;
    const [a, b] = await Promise.all([ask(), ask()]);
    assert.equal(a, b, name);
    const [play, grown] = JSON.parse(a);
    assert.equal(grown, null, "a UA16 drama has no public address");
    const hours = (new Date(play.expires_at) - Date.now()) / 3_600_000;
    assert.ok(hours >= 48 && hours <= 72, `${name} ${hours} hours`);
    assert.deepEqual([play.file, play.spare], ["master.m3u8", null], "a plain name, and room for a second base address");
    const before = edge.stats.reads;
    const answers = await Promise.all(Array.from({ length: 50 }, () => get(play, play.file)));
    assert.ok(answers.every((x) => x.status === 200), name);
    assert.equal(edge.stats.reads - before, 1, "50 callers at once, one read of the store");
    const next = { base: play.base.replace(one.package, two.package), query: play.query };
    assert.equal((await get(next, play.file)).status, 403, `${name} next package`);
  }
});

test("no edge: the pass says so and free plays are empty; a bad setting stops the boot by name only", async () => {
  const off = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", EDGE_SUPPLIER: "" });
  await grant(viewer, dramaB.id);
  const r = await pass(off, dramaB.id, viewer);
  assert.deepEqual([r.status, await code(r)], [503, "PLAYBACK_UNAVAILABLE"]);
  await off.stop();
  const good = sites.cloudfront.env;
  const secret = "not-a-key-0123456789";
  const ec = generateKeyPairSync("ec", { namedCurve: "prime256v1", publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } }).privateKey;
  for (const [key, value] of [["EDGE_SIGNING_KEY", secret], ["EDGE_SIGNING_KEY", ec], ["EDGE_KEY_ID", ""], ["EDGE_BASE_URL", "http://edge.example"], ["EDGE_SUPPLIER", "other"]]) {
    const api = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", ...good, [key]: value });
    assert.equal(await api.exited, 1, key);
    const out = api.logs.join("\n");
    assert.match(out, new RegExp(`Invalid ${key}`, "u"));
    assert.ok(!out.includes(secret));
  }
});

test("no signed address, key or policy reaches the log", () => {
  for (const { api, env } of Object.values(sites)) {
    const out = api.logs.join("\n");
    assert.ok(!/Policy=|bcdn_token|Signature=|HS256-/u.test(out));
    assert.ok(!out.includes(env.EDGE_SIGNING_KEY));
  }
});
