// VD-107 (plan 07): handles that would pass for the platform, a bank or a known channel are stopped when they are made.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { outcome } from "./drama.ts";
import { Studio } from "./drama-studio.ts";

/** @type {Studio} */
let known;
/** @type {Studio} */
let copier;
before(async () => {
  known = await Studio.open("handles");
  copier = await Studio.of(known.s);
});
after(() => known.s.close());

/** Whether this creator got the handle. @param {Studio} who @param {string} handle */
async function claims(who, handle) {
  const add = "insert into app.handles (handle, channel_id) values ($1, $2)";
  const free = "update app.handles set current = false where channel_id = $1 and current";
  await who.s.as(who.creator, free, [who.channel]);
  const got = await outcome(who.s.as(who.creator, add, [handle, who.channel]));
  assert.ok([0, "23514", "23P01", "23505"].includes(got), `${handle}: ${got}`);
  return got === 0;
}
const GIVEN = "aarav diya kabir meera rohan sana vikram zoya farhan ishaan".split(" ");
const FAMILY = "kapoor sharma khan films verma studio nair stories kahani bose".split(" ");
const names = GIVEN.flatMap((one) => FAMILY.map((two) => `${one}${two}`));

test("VD-107.05 reserved words stay reserved with digits and underscores around them", async () => {
  const words =
    "tribe admin official support rbi sbi hdfc icici upi help police payments news login privacy".split(
      " ",
    );
  const tails = ["1", "_24", "_", "2026"];
  for (const word of words)
    for (const tail of tails) assert.equal(await claims(copier, word + tail), false, word + tail);
  for (const taken of ["tribe_help", "rbi_official", "sbi_bonus", "team_tribe", "my_admin"])
    assert.equal(await claims(copier, taken), false, taken);
});

test("VD-107.05 a reserved name is not to be had in another spelling; rbl and upl are ordinary names", async () => {
  const swapped =
    "supp0rt officia1 adrnin adm1n tr1be triibe rb1 sb1_bank my_up1 hdffc supp0rt24 he1p l0gin pay_rnents".split(
      " ",
    );
  for (const name of swapped) assert.equal(await claims(copier, name), false, name);
  for (const name of ["rbl", "upl", "rbl_fans", "tribes", "supporter", "helper", "sbin", "fed"])
    assert.equal(await claims(copier, name), true, name);
});

test("VD-107.06 a look-alike of a known handle is stopped for others, not for its own channel", async () => {
  /** @type {((name: string) => string)[]} */
  const swaps = [
    (name) => name.replace("o", "0"),
    (name) => name.replace("l", "1"),
    (name) => name.replace("m", "rn"),
    (name) => `${name.slice(0, 3)}_${name.slice(3)}`,
    (name) => name.replace(/[aeiou]/u, "$&$&"),
  ];
  const fifty = names.filter((_, i) => i % 2 === 0);
  for (const name of fifty) assert.equal(await claims(known, name), true, name);
  let tried = 0;
  for (const name of fifty)
    for (const copy of swaps.map((swap) => swap(name)).filter((form) => form !== name)) {
      tried += 1;
      assert.equal(await claims(copier, copy), false, copy);
    }
  assert.ok(tried >= 100, `${tried} tried`);
  assert.equal(await claims(known, "aarav_kapoor"), true, "its own channel may");
});

test("VD-107.06 honest names pass: at most 2 of 200 are stopped", async () => {
  const honest = names.flatMap((name) => [`${name}tv`, `the${name}`]);
  assert.equal(honest.length, 200);
  let stopped = 0;
  for (const name of honest) if (!(await claims(copier, name))) stopped += 1;
  assert.ok(stopped <= 2, `${stopped} stopped`);
});

test("VD-107.06 o and 0, l and 1, m and rn, a letter twice, an underscore: none of 250 look-alikes of 50 known handles gets in", async () => {
  const first = "kamal komal nirmal amol vimal milan shyamal bilal sonal payal".split(" ");
  const second = "mohan omkar moksh sohom gomti".split(" ");
  const fifty = first.flatMap((one) => second.map((two) => `${one}${two}`));
  /** @type {((name: string) => string)[]} */
  const swaps = [
    (name) => name.replace("o", "0"),
    (name) => name.replace("l", "1"),
    (name) => name.replace("m", "rn"),
    (name) => name.replace("a", "aa"),
    (name) => `${name.slice(0, 4)}_${name.slice(4)}`,
  ];
  for (const name of fifty) assert.equal(await claims(known, name), true, name);
  const add = "insert into app.handles (handle, channel_id) values ($1, $2)";
  const free = "update app.handles set current = false where channel_id = $1 and current";
  await copier.s.as(copier.creator, free, [copier.channel]);
  let stopped = 0;
  for (const name of fifty)
    for (const copy of swaps.map((swap) => swap(name))) {
      assert.notEqual(copy, name);
      const got = await outcome(copier.s.as(copier.creator, add, [copy, copier.channel]));
      assert.equal(got, "23P01", `${copy}: stopped because it looks like ${name}`);
      stopped += 1;
    }
  assert.equal(stopped, 250);
});
