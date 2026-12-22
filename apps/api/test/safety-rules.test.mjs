// VD-717, VD-718 through the API: the rules anybody reads, the acceptance, the choices, and what a second account sees.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { texts } from "../../../db/test/rule-texts.ts";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("rulesapi");
after(close);

/** @param {string} scope */
async function publish(scope) {
  const r = await call("POST /staff/rules", texts(scope), await db.staff("admin"));
  assert.equal(r.status, 201);
  return r.body.edition;
}
/** The current community rules. @param {string} locale */
async function read(locale) {
  const items = rowsOf((await call("GET /public/rules")).body.items);
  const one = items.find((r) => r.scope === "community" && r.locale === locale);
  assert.ok(one);
  return one;
}

test("anybody reads the current rules in both languages; an acceptance names edition and digest", async () => {
  const edition = await publish("community");
  const [en, hi] = [await read("en"), await read("hi")];
  const { en: english, hi: hindi } = texts("community");
  assert.deepEqual([en.edition, en.body, hi.body], [edition, english, hindi]);
  const [me, other] = [await db.person(), await db.person()];
  const input = { scope: "community", edition, digest: hi.digest };
  assert.equal((await call("POST /me/rules", input)).status, 401);
  assert.deepEqual((await call("GET /me/rules", null, me)).body.open, ["community"]);
  assert.equal(
    (await call("POST /me/rules", { ...input, digest: "0".repeat(64) }, me)).status,
    400,
  );
  assert.equal((await call("POST /me/rules", { ...input, edition: 99 }, me)).status, 412);
  assert.equal((await call("POST /me/rules", input, me)).status, 200);
  assert.deepEqual((await call("GET /me/rules", null, me)).body.open, []);
  assert.deepEqual((await call("GET /me/rules", null, other)).body.open, ["community"]);
});

test("the four choices are read and changed by their owner alone", async () => {
  const edition = await publish("privacy");
  const [me, other] = [await db.person(), await db.person()];
  const no = { messages: false, suggestions: false, research: false, offers: false };
  assert.equal((await call("GET /me/consents")).status, 401);
  assert.deepEqual((await call("GET /me/consents", null, me)).body, no);
  const yes = {
    purpose: "offers",
    given: true,
    edition,
    locale: "en",
    at: new Date().toISOString(),
  };
  assert.equal((await call("POST /me/consents", yes)).status, 401);
  assert.deepEqual((await call("POST /me/consents", yes, me)).body, { ...no, offers: true });
  assert.deepEqual((await call("GET /me/consents", null, other)).body, no);
  assert.equal((await call("POST /me/consents", { ...yes, edition: 99 }, me)).status, 412);
  assert.equal(
    (await call("POST /me/consents", { ...yes, purpose: "everything" }, me)).status,
    400,
  );
  assert.deepEqual((await call("POST /me/consents", { ...yes, given: false }, me)).body, no);
});

test("the three-month reminder stands in everybody's notices, also of those who join later", async () => {
  await db.admin("insert into app.broadcasts (kind) values ('rules_reminder')");
  const items = rowsOf((await call("GET /me/notices", null, await db.person())).body.items);
  assert.deepEqual(
    items.map((n) => n.kind),
    ["rules_reminder"],
  );
  assert.match(JSON.stringify(items[0]), /rules.*नियम/su);
});
