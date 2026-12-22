// VD-913.07: who has no right sees no figure, and whoever has it can read no viewer out of the page: not in an answer, not in a table
// behind it, not on the screen.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { pageLab } from "./live-browser.ts";
import { feed, onDuty, tell } from "./live-lab.ts";
import { ops, owned, rowsOf } from "./safety-kit.ts";

const lab = await pageLab("live_private", await freePort());
const { db, call, step, split, origin, phone, open, close } = lab;
after(close);

test("a viewer, a creator, staff without the role and staff whose role has ended see no figure on the page; one opening is one row", async () => {
  const late = await db.staff("senior");
  await db.admin("update app.staff_roles set ended_at = now() where account_id = $1", [late.id]);
  const people = {
    viewer: await db.person(),
    creator: (await owned(db)).owner,
    "staff without the role": await db.staff("reviewer"),
    "staff whose role has ended": late,
  };
  for (const [kind, { token }] of Object.entries(people)) {
    const page = await phone(token);
    await page.goto(`${origin}/staff/`);
    await page.getByText("Your role does not open this page.").waitFor();
    assert.equal(await page.locator("[data-figure]:visible").count(), 0, kind);
    assert.equal(await page.evaluate("localStorage.getItem('pass')"), null, kind);
  }
  const stranger = await phone();
  await stranger.goto(`${origin}/staff/`);
  await stranger.getByLabel("Code from the authenticator app").waitFor();
  assert.equal(await stranger.locator("[data-figure]:visible").count(), 0);
  const senior = await db.staff("senior");
  await open(senior.token);
  const sql = "select count(*)::int as n from app.staff_log where staff_id = $1";
  assert.deepEqual(await db.admin(sql, [senior.id]), [{ n: 1 }]);
});

/** 21 people with accounts watch one drama and nine more in a small state; one of them is a creator with a name of his own. */
async function plant() {
  const [drama, { owner, d }] = [await db.drama(), await owned(db)];
  await db.admin("update app.channels set name = 'Marker Name' where id = $1", [d.channel]);
  const named = "insert into app.handles (handle, channel_id) values ('marker_handle', $1)";
  await db.admin(named, [d.channel]);
  const people = [owner.id];
  while (people.length < 30) people.push((await db.person()).id);
  const episode = String(drama.episodes[0]);
  const told = people.map((viewer, i) => ({ viewer, episode, region: i < 21 ? "MH" : "SK" }));
  await Promise.all([feed(db, told), tell(db)]);
  await step();
  await split();
  await ops(db, "mark", "release", "--what", "Android 1.4.2", "--by", "operator-1");
  return { people, drama: drama.id };
}
const TABLES = ["live_figures", "live_calls", "live_splits", "live_days", "live_marks"];
/** Everything that whoever has the right can get: each answer, each table behind them, and the page itself. */
async function everything() {
  const staff = await onDuty(lab);
  const outer = rowsOf((await call("GET /staff/live/splits", null, staff)).body.rows);
  const groups = outer.map(({ way, value }) => `${String(way)}:${String(value)}`);
  const routes = ["hour", "fortnight", "year"].map((range) => `GET /staff/live?range=${range}`);
  for (const group of ["", ...groups])
    routes.push(`GET /staff/live/splits?inside=${encodeURIComponent(group)}`);
  /** @type {unknown[]} */
  const said = [(await call("POST /staff/live", {}, staff)).body];
  for (const route of routes) said.push((await call(route, null, staff)).body);
  for (const table of TABLES) {
    const own = "to_jsonb(t) - 'process' - 'id' - 'key'"; // random, and of no person
    said.push(await db.admin(`select ${own} as row from app.${table} t`));
  }
  const page = await open(staff.token);
  await page.locator(".where summary").first().waitFor();
  return { groups, text: `${JSON.stringify(said)}\n${await page.content()}` };
}

test("no answer, no table and no word on the screen holds a viewer's id, name, number or address, nor a group of nine", async () => {
  const { people, drama } = await plant();
  const { groups, text } = await everything();
  assert.ok(groups.includes(`drama:${drama}`) && groups.includes("app:1.4.0"), groups.join());
  assert.match(text, /"people": ?30/, "the crowd is there");
  assert.match(text, /Android 1\.4\.2/);
  const bare = people.map((id) => id.replaceAll("-", ""));
  const traces = [...people, ...bare, "Marker Name", "marker_handle", "SK"];
  assert.equal(
    traces.find((trace) => text.includes(trace)),
    undefined,
  );
  const raw = JSON.stringify(await db.admin("select viewer_id, region from app.watch_events"));
  assert.ok(
    [...people, "SK"].every((trace) => raw.includes(trace)),
    "the raw records hold them",
  );
  const ids = text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g);
  assert.deepEqual([...new Set(ids)], [drama], "the only id is that of the drama");
  const number = /\b(?:\+?91)?[6-9]\d{9}\b/;
  const address = /\b\d{1,3}(?:\.\d{1,3}){3}\b/;
  for (const form of [number, address, /[\w.]+@[\w.]+\.\w+/]) assert.doesNotMatch(text, form);
});
