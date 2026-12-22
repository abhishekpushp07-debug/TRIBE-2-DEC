// VD-716.01: a birth date is looked at once and dropped. The account keeps that its holder is over 18, since when, and by which text.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { backup, dataFile, shift } from "../../../db/test/child-kit.ts";
import { lab } from "../../../db/test/safety-kit.ts";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { stage } from "../dist/test/harness.js";

await ensureTemplate();
const clone = await cloneDb("agedeclared");
const db = await lab("agedeclared", clone);
const { phone, apis, close } = await stage(clone, 1);
after(async () => {
  await db.close();
  await close();
});

/** The ways a date is written down, in text or as seconds since 1970. @param {string} date */
function written(date) {
  const [year = "", month = "", day = ""] = date.split("-");
  const inWords = ["-", "/", ".", ""].flatMap((dot) => [
    [year, month, day].join(dot),
    [day, month, year].join(dot),
    [month, day, year].join(dot),
  ]);
  return [...inWords, String(Date.parse(date) / 1000)];
}
/** The day on which somebody becomes 18 tomorrow, two children, and seventeen grown people. */
async function dates() {
  const rows = await db.admin(
    "select to_char((now() at time zone 'Asia/Kolkata')::date - interval '18 years' + interval '1 day', 'YYYY-MM-DD') as day",
  );
  const refused = [...rows.map((r) => String(r.day)), "2011-08-23", "2016-11-29"];
  const taken = Array.from({ length: 17 }, (_, i) =>
    new Date(Date.UTC(1948, 2, 17) + i * 1187 * 86_400_000).toISOString().slice(0, 10),
  );
  return { taken, refused };
}

test("twenty planted birth dates, three of them refused: none is in the database, its backup, a log or an event; the data file says over 18 and when", async () => {
  const { taken, refused } = await dates();
  const people = [];
  for (const birthDate of [...taken, ...refused])
    people.push(await phone().join("480913", { birthDate }));
  assert.deepEqual(
    people.map((p) => p.status),
    [...taken.map(() => 201), ...refused.map(() => 403)],
  );
  const id = String(people.at(0)?.body.accountId);
  const own = await dataFile(db, id, shift(db).round);
  const kept = [backup(db.urls.app_user), own, ...apis.flatMap((api) => api.logs)].join("\n");
  for (const word of ["app.outbox_events", '"signed_in"', "over_18"])
    assert.ok(kept.includes(word), word); // all of it was read
  for (const text of [...taken, ...refused].flatMap(written))
    assert.equal(kept.includes(text), false, text);

  const [account = {}] = await db.admin(
    "select to_char(age_declared_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS') as at, terms_version as terms from app.accounts where id = $1",
    [id],
  );
  const facts = { over_18: "true", age_declared_at: account.at, terms_version: account.terms };
  for (const [name, value] of Object.entries(facts))
    assert.match(own, new RegExp(`${name}\\W+${String(value)}`), name);
});
