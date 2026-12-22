// VD-717.04, VD-717.05, VD-718.08 through the API: texts anybody reads, their older editions, and the notice in 23 languages.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startApi } from "../dist/test/harness.js";
import { texts } from "../../../db/test/rule-texts.ts";
import { TEST_KEY, served } from "../../../db/test/safety-api.ts";
import { caller, rowsOf } from "../../../db/test/safety-kit.ts";
import { wire } from "../../../db/test/wire.ts";

const { db, call, close } = await served("notice");
after(close);
const admin = await db.staff("admin");
/** @param {string} path @param {object} input @param {import("../../../db/test/safety-kit.ts").Person} [who] */
const desk = (path, input, who = admin) => call(`POST /staff/rules${path}`, input, who);
/** An API whose line to the database can be cut. */
async function reader() {
  const line = await wire(db.urls.app_user, "rule_editions");
  const env = { DATABASE_URL: line.url, SAFETY_KEY: TEST_KEY, API_ENABLE_TEST_PROBE: "0" };
  const api = await startApi(env);
  after(() => api.stop());
  after(line.close);
  return { ask: caller(api.url), cut: line.close };
}
const { ask, cut } = await reader();

test("VD-717.05 guests read both languages, with the date of every edition and the older ones", async () => {
  for (const [scope, mark] of [["community"], ["community", "\n\nNew."], ["creator"]])
    assert.equal((await desk("", texts(String(scope), mark))).status, 201);
  const now = await ask("GET /public/rules");
  assert.equal(now.status, 200);
  assert.match(now.cache ?? "", /^public, max-age=\d+, s-maxage=\d+, .*stale-if-error=86400$/u);
  /** @param {unknown} rows @param {string[]} names */
  const list = (rows, names) => rowsOf(rows).map((row) => names.map((name) => row[name]).join(" "));
  const languages = ["community 2 en", "community 2 hi", "creator 1 en", "creator 1 hi"];
  assert.deepEqual(list(now.body.items, ["scope", "edition", "locale"]), languages);
  const all = ["community 2", "community 1", "creator 1"];
  assert.deepEqual(list(now.body.editions, ["scope", "edition"]), all);
  for (const { publishedAt } of rowsOf(now.body.editions))
    assert.ok(Date.parse(String(publishedAt)) <= Date.now());

  const older = await ask("GET /public/rules/community/1");
  const { en, hi } = texts("community");
  assert.deepEqual(
    rowsOf(older.body.items).map(({ locale, body }) => [locale, body]),
    [
      ["en", en],
      ["hi", hi],
    ],
  );
  for (const path of ["community/3", "community/x", "nothing/1", "community/0"])
    assert.equal((await ask(`GET /public/rules/${path}`)).status, 404, path);
  const member = await ask("GET /public/rules", null, await db.person());
  assert.deepEqual(member, now, "a signed-in reader gets the same bytes");
});

test("VD-717.05 guests read the rules and an older edition also while the database is stopped", async () => {
  const [now, older] = [await ask("GET /public/rules"), await ask("GET /public/rules/community/1")];
  assert.deepEqual([now.status, older.status], [200, 200]);
  cut();
  const end = performance.now() + 6000;
  while (performance.now() < end) {
    assert.deepEqual(await ask("GET /public/rules"), now, "the database is stopped");
    assert.deepEqual(await ask("GET /public/rules/community/1"), older);
    await new Promise((ok) => setTimeout(ok, 250));
  }
});

test("VD-717.04 every code leads to a paragraph that both languages have; a text without one, or with a blank, is not published", async () => {
  const { body } = await call("GET /public/rules");
  const [en = "", hi = ""] = rowsOf(body.items).map((r) => String(r.body));
  const codes = Object.entries(body.codes ?? {});
  assert.ok(codes.length > 90, `${codes.length} codes`);
  for (const [code, paragraph] of codes)
    for (const text of [en, hi])
      assert.ok(text.includes(`{#${String(paragraph)}}`), `${code}: ${String(paragraph)}`);

  const good = texts("community");
  const cutText = { ...good, hi: good.hi.replace("{#strikes}", "") };
  const blank = { ...good, en: `${good.en} [[Name of the company]]` };
  const count = "select count(*)::int as n from app.rule_editions";
  const before = await db.admin(count);
  for (const [bad, path] of [
    [cutText, "hi.strikes"],
    [blank, "en"],
  ]) {
    const refused = await desk("", Object(bad));
    assert.deepEqual([refused.status, refused.body.code], [400, "VALIDATION_FAILED"]);
    assert.equal(rowsOf(refused.body.issues)[0]?.path, path);
  }
  assert.deepEqual(await db.admin(count), before, "0 rows");
});

/** The digest of one language more, signed by these. @param {{ edition: unknown, locale: string }} which @param {string[]} roles */
async function load(which, roles) {
  const added = await desk("/languages", { ...which, body: `The notice in ${which.locale}` });
  assert.equal(added.status, 201, JSON.stringify(added.body));
  for (const role of roles) {
    const signature = { role, name: "Test Signer", signedOn: "2026-12-20" };
    const signed = await desk("/signatures", { digest: added.body.digest, ...signature });
    assert.equal(signed.status, 201);
  }
  return added.body.digest;
}
/** @param {string} locale */
async function notice(locale) {
  const { status, body } = await call(`GET /public/privacy/${locale}`);
  assert.equal(status, 200, locale);
  return body;
}

test("VD-718.08 the notice has 23 slots, each with its version and both signatures", async () => {
  const { edition } = (await desk("", texts("privacy"))).body;
  await load({ edition, locale: "te" }, []);
  await load({ edition, locale: "kn" }, ["lawyer"]);
  await load({ edition, locale: "ml" }, ["reader"]);
  const digest = await load({ edition, locale: "ta" }, ["lawyer", "reader"]);
  await load({ edition, locale: "mr" }, ["lawyer", "reader"]);
  const slots = rowsOf((await call("GET /public/privacy")).body.items);
  assert.equal(
    slots.map((s) => s.locale).join(" "),
    "en as bn brx doi gu hi kn ks kok mai ml mni mr ne or pa sa sat sd ta te ur",
  );
  const signed = slots.filter((s) => s.lawyer !== null && s.reader !== null);
  assert.deepEqual(
    signed.map((s) => s.locale),
    ["mr", "ta"],
  );
  const tamil = slots.find((s) => s.locale === "ta");
  assert.partialDeepStrictEqual(tamil, {
    edition,
    digest,
    lawyer: "2026-12-20",
    reader: "2026-12-20",
  });
  assert.equal(slots.find((s) => s.locale === "ur")?.digest, null);
});

test("VD-718.08 a language that is missing or not signed twice is read in English with one line; a new edition is signed anew", async () => {
  const ta = await notice("ta");
  assert.deepEqual([ta.locale, ta.body, ta.line], ["ta", "The notice in ta", null]);
  const named = {
    ur: "Urdu",
    te: "Telugu",
    kn: "Kannada",
    ml: "Malayalam",
    hi: "हिंदी",
    en: "lawyer has not checked",
  };
  for (const [locale, name] of Object.entries(named)) {
    const { locale: shown, body, line } = await notice(locale);
    assert.deepEqual([shown, body], ["en", texts("privacy").en], locale);
    assert.ok(String(line).includes(name), String(line));
    assert.doesNotMatch(String(line), /\n/u, "one line");
  }
  assert.equal((await call("GET /public/privacy/fr")).status, 404);

  const { edition } = ta;
  const read = {
    purpose: "offers",
    given: true,
    edition,
    locale: "ta",
    at: new Date().toISOString(),
  };
  const { status, body } = await call("POST /me/consents", read, await db.person());
  assert.deepEqual([status, body.offers], [200, true], "a yes names the language that was read");
  const next = await desk("", texts("privacy", "\n\nNew."));
  assert.equal(next.body.edition, Number(edition) + 1);
  assert.equal((await notice("mr")).locale, "en", "a new edition is signed anew");
});

test("VD-718.08 only an admin loads a language or a signature; an older edition, a second text and an unknown digest are refused", async () => {
  const { edition } = (await desk("", texts("privacy", "\n\nNewer."))).body;
  const more = { edition, locale: "gu", body: "The notice in gu" };
  const signature = {
    digest: "0".repeat(64),
    role: "lawyer",
    name: "Test Signer",
    signedOn: "2026-12-20",
  };
  const [reviewer, member] = [await db.staff("reviewer"), await db.person()];
  for (const [path, input] of Object.entries({ "/languages": more, "/signatures": signature })) {
    assert.equal((await call(`POST /staff/rules${path}`, input)).status, 401);
    assert.equal((await desk(path, input, member)).status, 404);
    assert.equal((await desk(path, input, reviewer)).status, 403);
  }
  /** @param {object} change */
  const add = async (change) => (await desk("/languages", { ...more, ...change })).status;
  assert.equal(await add({}), 201);
  assert.equal(await add({}), 201, "the same text again changes nothing");
  assert.equal(await add({ body: "Another" }), 409);
  assert.equal(await add({ edition: 1 }), 412);
  assert.equal(await add({ locale: "fr" }), 400);
  assert.equal(await add({ body: "[[Name]]" }), 400);
  assert.equal((await desk("/signatures", signature)).status, 404);
  const rows = "select count(*)::int as n from app.rule_editions where locale = 'gu'";
  assert.deepEqual(await db.admin(rows), [{ n: 1 }]);
});
