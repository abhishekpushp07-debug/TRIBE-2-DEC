// VD-301 to VD-305 and VD-321: signed play addresses, checked by a local edge that refuses the way the suppliers do.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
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
    const api = await startApi({ DATABASE_URL: d.urls.app_user, API_ENABLE_TEST_PROBE: "0", ...env });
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

test("a pass lives 30 minutes to 2 hours, ends with its grant, and is not renewed after a revoke", async () => {
  const site = sites.cloudfront;
  const { who, id, body } = await granted(site, dramaA.id);
  const left = (new Date(body.passes[0].expires_at) - Date.now()) / 60_000;
  assert.ok(left >= 30 && left <= 120, `${left} minutes`);
  const renew = (new Date(body.renew_after) - Date.now()) / 60_000;
  assert.ok(renew > 0 && renew < left, `renew after ${renew} minutes`);
  await admin.query("update app.grants set revoked_at = now() where id = $1", [id]);
  const again = await pass(site.api, dramaA.id, who);
  assert.deepEqual([again.status, await code(again)], [403, "EPISODE_LOCKED"]);
  const end = new Date(Date.now() + 40_000);
  const short = await granted(site, dramaA.id, end);
  assert.ok(new Date(short.body.passes[0].expires_at) <= end, "the pass ends no later than the grant");
  await admin.query("update app.grants set valid_until = now() where id = $1", [short.id]);
  assert.equal((await pass(site.api, dramaA.id, short.who)).status, 403);
});

test("a blocked viewer gets no new pass; a changed or missing pass id is refused", async () => {
  const site = sites.cloudfront;
  const { who, body } = await granted(site, dramaA.id);
  const [signed] = body.passes;
  const path = `${dramaA.episodes[5].package}/master.m3u8`;
  assert.match(signed.query, /^v=[0-9a-f]{16}&/u);
  assert.equal((await get(signed, path, signed.query.replace(/^v=[^&]+&/u, ""))).status, 403);
  assert.equal((await get(signed, path, signed.query.replace(/^v=./u, "v=z"))).status, 403);
  assert.equal((await get(signed, path)).status, 200);
  await admin.query("insert into app.pass_blocks (viewer_id, reason) values ($1, 'SHARED_PASS')", [who.id]);
  const refused = await pass(site.api, dramaA.id, who);
  assert.deepEqual([refused.status, await code(refused)], [403, "FORBIDDEN"]);
  await admin.query("update app.pass_blocks set until = now() where viewer_id = $1", [who.id]);
  assert.equal((await pass(site.api, dramaA.id, who)).status, 200);
});

test("a download pass lives 7 days and needs a grant that lives as long", async () => {
  const { api } = sites.cloudfront;
  const long = await granted(sites.cloudfront, dramaA.id);
  const body = await (await pass(api, dramaA.id, long.who, "?download=1")).json();
  const days = (new Date(body.passes[0].expires_at) - Date.now()) / 86_400_000;
  assert.ok(days > 6.9 && days <= 7, `${days} days`);
  const short = await granted(sites.cloudfront, dramaA.id, new Date(Date.now() + 6 * 86_400_000));
  const refused = await pass(api, dramaA.id, short.who, "?download=1");
  assert.deepEqual([refused.status, await code(refused)], [409, "MOVE_REFUSED"]);
  assert.equal(await code(await pass(api, dramaA.id, stranger, "?download=1")), "EPISODE_LOCKED");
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
    assert.ok(hours >= 24 && hours <= 48, `${name} ${hours} hours`);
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
