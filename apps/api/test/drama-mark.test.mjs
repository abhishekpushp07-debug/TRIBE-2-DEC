// VD-320: the small code on a locked episode. It is made of chance and leads staff, with the case in hand, back to the play.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { owned } from "../../../db/test/safety-kit.ts";
import { served } from "../../../db/test/safety-api.ts";

const SIGNS = "346789ABCDEFGHJKLMNPQRTUVWXY";
const CODE = new RegExp(`^[${SIGNS}]{6}$`, "u");

/** @type {import("../../../db/test/safety-api.ts").Served} */
let site;
before(async () => {
  site = await served("marks", {
    EDGE_SUPPLIER: "bunny",
    EDGE_BASE_URL: "https://edge.example.invalid",
    EDGE_SIGNING_KEY: "a-zone-key-for-tests",
    RATE_LIMIT_IP_PER_MIN: "100000",
  });
});
after(() => site.close());

/** @typedef {import("../../../db/test/safety-kit.ts").Person} Person */
/** @param {Person[]} people @param {string[]} dramas */
const grant = (people, dramas) =>
  site.db.admin(
    `insert into app.grants (account_id, drama_id, source, source_key)
     select a, d, 'promo', gen_random_uuid()::text from unnest($1::uuid[]) a, unnest($2::uuid[]) d`,
    [people.map((p) => p.id), dramas],
  );
/** @param {Person} who @param {string} drama */
const play = async (who, drama) => {
  const { status, body } = await site.call(`POST /dramas/${drama}/pass`, null, who);
  assert.equal(status, 200);
  return { who: who.id, drama, code: String(body.mark) };
};
/** A reviewer who has taken a case about each of these dramas. @param {string[]} dramas */
async function inHand(dramas) {
  const staff = await site.db.staff("reviewer");
  /** @type {Map<string, string>} */
  const cases = new Map();
  for (const drama of dramas) {
    const c = await site.db.report(drama, "privacy");
    await site.db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
    cases.set(drama, String(c.id));
  }
  return { staff, cases };
}
/** How often two codes of a group show the same sign at the same place. @param {string[][]} groups */
function alike(groups) {
  let [same, all] = [0, 0];
  for (const codes of groups)
    codes.forEach((a, i) => {
      for (const b of codes.slice(i + 1))
        for (let at = 0; at < 6; at++) {
          all++;
          if (a[at] === b[at]) same++;
        }
    });
  return same / all;
}

test("VD-320.01 a thousand plays carry a thousand codes of six clear signs, and each leads staff back to its play", async () => {
  const people = await Promise.all(Array.from({ length: 50 }, () => site.db.person()));
  const dramas = (await Promise.all(Array.from({ length: 20 }, () => site.db.drama(8, 8)))).map(
    (d) => d.id,
  );
  await grant(people, dramas);
  const plays = [];
  for (const who of people)
    plays.push(...(await Promise.all(dramas.map((drama) => play(who, drama)))));
  assert.equal(plays.length, 1000);
  for (const { code } of plays) assert.match(code, CODE);
  assert.equal(new Set(plays.map((p) => p.code)).size, 1000, "no code twice");

  /** @param {"who" | "drama"} by */
  const groups = (by) =>
    [...Map.groupBy(plays, (p) => p[by]).values()].map((g) => g.map((p) => p.code));
  const chance = 1 / SIGNS.length;
  for (const by of /** @type {const} */ (["who", "drama"])) {
    const share = alike(groups(by));
    assert.ok(
      Math.abs(share - chance) < chance / 5,
      `${by}: ${share} of the signs alike, by chance ${chance}`,
    );
  }

  const { staff, cases } = await inHand(dramas);
  const find = `select account_id, drama_id, from_at <= now() and seen_at >= from_at as timed from app.find_play($1, $2)`;
  let right = 0;
  for (const { who, drama, code } of plays) {
    const [found] = await site.db.as(staff.id, find, [cases.get(drama), code]);
    assert.deepEqual(found, { account_id: who, drama_id: drama, timed: true });
    right++;
  }
  assert.equal(right, 1000);
});

test("VD-320.01 one phone keeps its code for the day, another phone and another day have their own, and a kept code is never given again", async () => {
  const [who, d] = [await site.db.person(), await site.db.drama(8, 8)];
  await grant([who], [d.id]);
  const { code } = await play(who, d.id);
  const again = await Promise.all(Array.from({ length: 10 }, () => play(who, d.id)));
  assert.deepEqual(new Set(again.map((p) => p.code)), new Set([code]), "asked for again");
  const rows = "select count(*)::int as n from app.play_marks where account_id = $1";
  assert.deepEqual(await site.db.admin(rows, [who.id]), [{ n: 1 }]);

  await site.db.admin("update app.play_marks set day = day - 1 where code = $1", [code]);
  const next = await play(who, d.id);
  assert.notEqual(next.code, code, "the next day");
  const make = "select app.mark_play($1, $2, $3) as code";
  const session = (await site.db.admin("select gen_random_uuid() as id"))[0]?.id;
  const free = "ABCDEF";
  const other = [d.id, session, [code, next.code, free]];
  assert.deepEqual(
    await site.db.as(who.id, make, other),
    [{ code: free }],
    "taken ones are passed over",
  );
  await assert.rejects(
    site.db.admin(
      "insert into app.play_marks (code, drama_id, day) values ($1, $2, current_date - 179)",
      [free, d.id],
    ),
    { code: "23505" },
    "as long as it is kept",
  );
});

test("VD-320.01 a play that opens nothing locked has no code and leaves no row", async () => {
  const [who, d] = [await site.db.person(), await site.db.drama(8, 8)];
  const refused = await site.call(`POST /dramas/${d.id}/pass`, null, who);
  assert.deepEqual(
    [refused.status, refused.body.code, "mark" in refused.body],
    [403, "EPISODE_LOCKED", false],
  );
  const nobody = await site.call(`POST /dramas/${d.id}/pass`);
  assert.deepEqual([nobody.status, nobody.body.code], [401, "NOT_AUTHENTICATED"]);
  const rows = "select count(*)::int as n from app.play_marks where drama_id = $1";
  assert.deepEqual(await site.db.admin(rows, [d.id]), [{ n: 0 }]);
  await assert.rejects(site.db.as(who.id, "select * from app.play_marks"), { code: "42501" });
});

/** @param {string} staff */
const log = (staff) =>
  site.db.admin(
    "select act, case_id, subject, reason, refused from app.staff_log where staff_id = $1 order by at",
    [staff],
  );
/** A drama that somebody has watched, and what staff would ask. */
async function watched() {
  const [{ d, owner }, who] = [await owned(site.db), await site.db.person()];
  await grant([who], [d.id]);
  const { code } = await play(who, d.id);
  const { staff, cases } = await inHand([d.id]);
  const id = String(cases.get(d.id));
  const path = `GET /staff/cases/${id}/plays/${code}`;
  /** @param {string} [token] */
  const look = async (token) => {
    const { status, body } = await site.call(path, null, { token });
    return [status, body.code];
  };
  return { d, owner, who, code, staff, id, look };
}

test("VD-320.03 a viewer, a creator, nobody and staff without the case turn no code into a play; each staff try is written down", async () => {
  const { owner, who, staff, id, look } = await watched();
  assert.deepEqual(await look(), [401, "SESSION_EXPIRED"], "nobody");
  for (const token of [who.token, owner.token, staff.viewer])
    assert.deepEqual(await look(token), [404, "NOT_FOUND"], "a session of the app");
  const refused = { act: "staff.refused", case_id: null, subject: id, refused: true };
  for (const role of ["reviewer", "senior", "admin"]) {
    const other = await site.db.staff(role);
    assert.deepEqual(await look(other.token), [403, "FORBIDDEN"], role);
    assert.deepEqual(await log(other.id), [{ ...refused, reason: "findPlay_FORBIDDEN" }]);
  }
  await site.db.as(staff.id, "select app.case_decide($1, 2, 'no_breach', false)", [id]);
  assert.deepEqual(await look(staff.token), [403, "FORBIDDEN"], "the case is decided");
  const end = "update app.staff_sessions set ended_at = now() where account_id = $1";
  await site.db.admin(end, [staff.id]);
  assert.deepEqual(await look(staff.token), [401, "SESSION_EXPIRED"], "an ended staff session");
});

test("VD-320.03 with the case in hand: the time, the drama and the account id, no number, and one line in the log", async () => {
  const { d, who, code, staff, id, look } = await watched();
  const elsewhere = await watched();
  const before = (await log(staff.id)).length;
  const { status, body } = await site.call(
    `GET /staff/cases/${id}/plays/${code.toLowerCase()}`,
    null,
    staff,
  );
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body).sort(), ["accountId", "dramaId", "from", "until"]);
  assert.deepEqual([body.accountId, body.dramaId], [who.id, d.id]);
  assert.ok(Math.abs(Date.parse(String(body.from)) - Date.now()) < 60_000, "the time of the play");
  assert.doesNotMatch(JSON.stringify(body), /phone|\+91|\b\d{10}\b/iu);
  assert.deepEqual((await log(staff.id)).slice(before), [
    { act: "play.find", case_id: id, subject: who.id, reason: "mark", refused: false },
  ]);

  const other = `GET /staff/cases/${id}/plays/${elsewhere.code}`;
  const wrong = await site.call(other, null, staff);
  assert.deepEqual([wrong.status, wrong.body.code], [404, "NOT_FOUND"], "a play of another drama");
  assert.deepEqual(await look(staff.token), [200, undefined], "a second look");
  const lines = (await log(staff.id)).slice(before + 1).map((r) => [r.act, r.reason]);
  assert.deepEqual(lines, [
    ["staff.refused", "findPlay_NOT_FOUND"],
    ["play.find", "mark"],
  ]);
});
