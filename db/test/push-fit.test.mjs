// VD-520.05, VD-520.06, VD-520.08: what is true at the moment of the send decides, and an address belongs to one session.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Clock, enter } from "./push-lab.ts";
import { india, Phones } from "./social-phones.ts";

/** @typedef {Awaited<ReturnType<Phones["fan"]>>} Fan */
/** @type {Phones} */
let p;
/** @type {import("./social-world.ts").World} */
let w;
before(async () => {
  p = await Phones.open("pushfit", "app.push_people");
  ({ w } = p);
});
after(async () => {
  await w.close();
});
/** @param {Clock} clock */
const devices = (clock) => clock.sent.map(({ device }) => device);

/** What can change while an alert waits: how it is changed, and how it is changed back. @type {Record<string, [(fan: Fan, drama: string) => Promise<unknown>, (fan: Fan, drama: string) => Promise<unknown>]>} */
const CHANGES = {
  follow: [
    ({ me }, id) => w.call(`DELETE /api/v1/me/dramas/${id}/follow`, me),
    ({ me }, id) => w.call(`PUT /api/v1/me/dramas/${id}/follow`, me),
  ],
  bell: [
    ({ me }, id) => w.call(`PUT /api/v1/me/dramas/${id}/follow`, me, { alerts: "none" }),
    ({ me }, id) => w.call(`PUT /api/v1/me/dramas/${id}/follow`, me, { alerts: "all" }),
  ],
  block: [
    ({ me }) =>
      w.admin.query("insert into app.blocks (owner_id, account_id) values ($1, $2)", [
        me.id,
        p.creator.id,
      ]),
    ({ me }) => w.admin.query("delete from app.blocks where owner_id = $1", [me.id]),
  ],
  consent: [({ me }) => p.says(me, "messages", false), ({ me }) => p.says(me, "messages", true)],
  drama: [
    (_, id) => w.admin.query("update app.dramas set held = true where id = $1", [id]),
    (_, id) => w.admin.query("update app.dramas set held = false where id = $1", [id]),
  ],
};

test("follow, bell, block, consent and drama changed while the alert waits: 0 sends, and changed back: sent", async () => {
  for (const [name, [change, back]] of Object.entries(CHANGES)) {
    await p.clear();
    const [{ id }, { id: other }] = [await p.story(), await p.story()];
    const [changed, restored] = [await p.fan([id]), await p.fan([other])];
    const clock = new Clock(p, india(1, "23:10"));
    await p.releases([id, other], clock.now);
    await clock.to(india(1, "23:20"));
    await change(changed, id);
    await change(restored, other);
    await clock.to(india(2, "07:00"));
    await back(restored, other);
    await clock.to(india(2, "09:00"));
    assert.deepEqual(devices(clock), [restored.id], name);
  }
});

test("an alert waits for A, A signs out, B signs in on the same phone: nothing of A rings there, and a dump shows no address", async () => {
  await p.clear();
  const { id } = await p.story();
  const a = await p.fan([id]);
  const clock = new Clock(p, india(3, "23:10"));
  await p.release(id, clock.now);
  await enter(p, a.me.id, [{ kind: "reply", at: clock.now }]);
  await clock.to(india(3, "23:30"));
  assert.equal(
    await w.count("select count(*) n from app.push_people where line_at is not null"),
    1,
  );
  const out = await fetch(new URL("/api/v1/me/session/end", w.api.url), {
    method: "POST",
    headers: { authorization: `Bearer ${a.me.token}`, "idempotency-key": randomUUID() },
  });
  assert.equal(out.status, 200, await out.text());
  const b = await w.person();
  const moved = await w.call("PUT /api/v1/me/devices", b, { token: a.token, zone: "Asia/Kolkata" });
  assert.equal(moved.status, 200);
  await p.says(b, "messages", true);
  const tables = ["devices", "push_people", "push_sends"].flatMap((name) => ["-t", `app.${name}`]);
  const script = join(import.meta.dirname, "../../scripts/pg-local.sh");
  const dump = execFileSync("bash", [script, "pg_dump", "-a", ...tables, "-d", w.name], {
    encoding: "utf8",
  });
  assert.ok(dump.includes(b.id), "the phone is in the dump");
  assert.ok(!dump.includes(a.token) && !dump.includes("test-address"));
  await clock.to(india(4, "12:00"));
  assert.deepEqual(clock.sent, []);
});

test("after its first refusal an address is gone and the next release goes to nobody", async () => {
  await p.clear();
  const { id } = await p.story();
  const gone = await p.fan([id]);
  const clock = new Clock(p, india(5, "12:00"));
  let asked = 0;
  clock.supplier = (messages) => {
    asked += messages.length;
    return { dead: messages.map((message) => message.device) };
  };
  await p.release(id, clock.now);
  await clock.to(india(5, "13:00"));
  assert.equal(asked, 1);
  assert.equal(await w.count("select count(*) n from app.devices where id = $1", [gone.id]), 0);
  await clock.to(india(6, "12:00"));
  await p.release(id, clock.now);
  await clock.to(india(6, "13:00"));
  assert.equal(asked, 1, "0 further sends");
});

test("the refusal of an old address that comes after the renewal leaves the new one", async () => {
  await p.clear();
  const { id } = await p.story();
  const { me, id: old } = await p.fan([id]);
  const clock = new Clock(p, india(7, "12:00"));
  await p.release(id, clock.now);
  let fresh = "";
  clock.supplier = async (messages) => {
    assert.deepEqual(
      messages.map((message) => message.device),
      [old],
    );
    fresh = (await p.phone(me)).id;
    return { dead: [old] };
  };
  await clock.to(india(7, "12:01"));
  assert.equal(await w.count("select count(*) n from app.devices where id = $1", [fresh]), 1);
  clock.supplier = () => ({ dead: [] });
  await clock.to(india(8, "12:00"));
  await p.release(id, clock.now);
  await clock.to(india(8, "13:00"));
  assert.deepEqual(devices(clock), [fresh]);
});
