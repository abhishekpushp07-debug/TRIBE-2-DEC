// VD-709, VD-712 through the API: a claim without an account, its ticket, the creator's answer, and the declaration.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, api, call, close } = await served("claimsapi");
after(close);
const CLAIMANT = {
  name: "Marker Person",
  address: "Marker Street 7",
  email: "marker@example.invalid",
};
/** @param {string[]} ids @param {object} [more] */
const body = (ids, more = {}) => ({
  kind: "episode",
  ids,
  work: "My film of 2024",
  proof: "https://example.invalid/film",
  claimant: CLAIMANT,
  goodFaith: true,
  accurate: true,
  signature: "Marker Person",
  ...more,
});

const creator = () => owned(db);

test("a full claim gets a ticket; each missing part is named and nothing is hidden", async () => {
  const { d } = await creator();
  const id = String(d.episodes[0]);
  const good = await call("POST /public/claims", body([id]));
  assert.equal(good.status, 201);
  for (const [part, value] of Object.entries({
    work: "",
    proof: "",
    goodFaith: false,
    accurate: false,
    signature: "",
    ids: [],
  })) {
    const r = await call("POST /public/claims", body([id], { [part]: value }));
    assert.equal(r.status, 400);
    assert.match(JSON.stringify(r.body.issues), new RegExp(part));
  }
  assert.equal((await call("POST /public/claims", body([randomUUID()]))).status, 404);
  const seen = await db.as(null, "select id from app.episodes where drama_id = $1", [d.id]);
  assert.equal(seen.length, 6, "a claim hides nothing by itself");
  const key = randomUUID();
  const twice = await Promise.all(
    [1, 2, 3].map(() => call("POST /public/claims", body([id]), { key })),
  );
  assert.equal(new Set(twice.map((r) => r.body.receipt)).size, 1);
  const [row] = await db.admin("select encode(claimant, 'escape') as raw from app.claims limit 1");
  assert.doesNotMatch(String(row?.raw) + api.logs.join(), /Marker|marker@/);
});

test("from the claim to the creator's answer: each side reads the case, never the other's contact", async () => {
  const { d, owner } = await creator();
  const id = String(d.episodes[0]);
  const ticket = (await call("POST /public/claims", body([id]))).body;
  const proof = { receipt: ticket.receipt, code: ticket.code };
  const [c] = await db.admin("select id from app.cases where target_id = $1", [id]);
  const staff = await db.staff("reviewer");
  const file = await call(`GET /staff/cases/${String(c?.id)}`, null, staff);
  assert.match(JSON.stringify(file.body), /Marker Street 7/, "staff read the claimant");
  await call(`POST /staff/cases/${String(c?.id)}/claim`, { version: 1 }, staff);
  await call(
    `POST /staff/cases/${String(c?.id)}/decide`,
    { version: 2, decision: "remove" },
    staff,
  );
  const [notice] = rowsOf((await call("GET /me/notices", null, owner)).body.items);
  assert.doesNotMatch(JSON.stringify(notice), /Marker|marker@/);
  const counter = `POST /me/notices/${String(notice?.id)}/counter`;
  const answer = {
    text: "It is my own work",
    accurate: true,
    contact: { name: "Other Person", address: "Other Street", email: "other@example.invalid" },
  };
  assert.equal((await call(counter, answer)).status, 401);
  assert.equal((await call(counter, answer, await db.person())).status, 404);
  assert.equal((await call(counter, { ...answer, accurate: false }, owner)).status, 400);
  assert.equal((await call(counter, answer, owner)).status, 201);
  assert.equal((await call(counter, answer, owner)).status, 409);
  const state = await call("POST /public/claims/state", proof);
  const [target] = rowsOf(state.body.targets);
  assert.deepEqual([target?.state, target?.counter], ["removed", "It is my own work"]);
  assert.ok(Date.parse(String(target?.returnAt)) > Date.now() + 20 * 86_400_000);
  assert.doesNotMatch(JSON.stringify(state.body), /Other Person|other@/);
  assert.equal(
    (await call("POST /public/claims/state", { ...proof, code: "0000000000" })).status,
    404,
  );
  assert.equal((await call("POST /public/claims/withdraw", proof)).status, 200);
  assert.equal((await call("POST /public/claims/withdraw", proof)).status, 409);
});

test("the creator declares the rights; another account finds nothing", async () => {
  const { d, owner } = await creator();
  const path = `/dramas/${d.id}/rights`;
  const rights = { picture: "own", story: "licensed", music: "none" };
  assert.equal((await call(`PUT ${path}`, rights, owner)).status, 400, "licensed without proof");
  const full = { ...rights, proof: "https://example.invalid/licence" };
  assert.equal((await call(`PUT ${path}`, full)).status, 401);
  assert.equal((await call(`PUT ${path}`, full, await db.person())).status, 404);
  assert.equal((await call(`PUT ${path}`, full, owner)).status, 200);
  assert.equal((await call(`GET ${path}`, null, owner)).body.story, "licensed");
  assert.equal((await call(`GET ${path}`, null, await db.person())).status, 404);
});
