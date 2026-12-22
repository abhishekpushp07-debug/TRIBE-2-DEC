// VD-622.05, VD-617.02: who sees the numbers of a channel and who its earnings, with the roles of ruling 47 planted in the one
// function that every Studio call asks. VD-623 brings that function with its real table; nothing else changes then.
import assert from "node:assert/strict";
import { test } from "node:test";
import { admin, newAccount } from "./drama-lab.ts";
import { clockTime, creator, dayOf, get, released } from "./compare-lab.ts";

const [one, two] = [await released(clockTime(30, "20:00")), await released(clockTime(31, "20:00"))];
const [{ channel_id: channel }] = (
  await admin.query("select channel_id from app.dramas where id = $1", [one.id])
).rows;
await admin.query(`
  create table public.team (channel_id uuid, account_id uuid, role text);
  grant select on public.team to owner_migrator;
  create or replace function app.may_studio(p_channel uuid, p_wanted text) returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select from public.team t where t.channel_id = p_channel and t.account_id = (select app.me()) and p_wanted = any (case t.role
      when 'owner' then array['read', 'numbers', 'earnings', 'sell', 'team', 'edit', 'captions']
      when 'editor' then array['read', 'numbers', 'edit', 'captions'] when 'viewer' then array['read', 'numbers'] else array['read', 'captions'] end)) $$`);
/** @param {import("@tribe/fixtures").SeededAccount} who @param {string} role */
const join = async (who, role) => {
  await admin.query("insert into public.team values ($1, $2, $3)", [channel, who.id, role]);
  return who;
};
await join(creator, "owner");
const editor = await join(await newAccount(), "editor");
const viewer = await join(await newAccount(), "viewer");
const captions = await join(await newAccount(), "subtitles");
const stranger = await newAccount();

const EARNINGS = [`dramas/${one.id}/earnings?price=49`, `channels/${String(channel)}/sales`];
const pair = `compare?dramas=${one.id},${two.id}&from=${dayOf(clockTime(7, "12:00"))}&to=${dayOf(clockTime(1, "12:00"))}`;

test("VD-622.05 every earnings call answers the owner alone: editor, viewer, subtitle role, stranger and a copied link are refused", async () => {
  for (const call of EARNINGS) {
    assert.equal((await get(call)).status, 200, call);
    for (const member of [editor, viewer, captions]) {
      const { status, body } = await get(call, member);
      assert.deepEqual([status, body.code], [403, "FORBIDDEN"], call);
      assert.doesNotMatch(JSON.stringify(body), /people|price|rupees|statement/u);
    }
    assert.equal((await get(call, stranger)).status, 404, call);
    assert.equal((await get(call, null)).status, 401, call);
  }
});

test("VD-617.02 a viewer of the team compares; the subtitle role does not; a member removed a moment ago gets nothing", async () => {
  assert.equal((await get(pair, viewer)).status, 200);
  assert.equal((await get(`dramas/${one.id}/usual`, viewer)).status, 200);
  assert.equal((await get(pair, captions)).status, 404);
  await admin.query("delete from public.team where account_id = $1", [viewer.id]);
  assert.equal((await get(pair, viewer)).status, 404);
  assert.equal((await get(`dramas/${one.id}/usual`, viewer)).status, 404);
  assert.equal(
    (await get(EARNINGS[0] ?? "", viewer)).status,
    404,
    "nor does he read any more that it exists",
  );
});
