// VD-506: a guest's history joins the account at sign-in.
import assert from "node:assert/strict";
import { test } from "node:test";
import { post, ticketFor, open, merge, row, rows } from "../../../db/test/viewer-lab.ts";
import {
  admin,
  FOREVER,
  newAccount,
  uuid,
  uuids,
  refusal,
  span,
} from "../../../db/test/drama-lab.ts";

test("guest history joins the account once: the newest position wins, nothing is lost or doubled", async () => {
  const who = await newAccount();
  const { ticket } = await ticketFor();
  const guest = open(ticket).viewer;
  const [onlyGuest, newer, older, onlyAccount, removed] = uuids(5);
  const now = Date.now();
  await row(guest, onlyGuest, { position: 100, seq: now });
  await row(guest, newer, { position: 200, seq: now });
  await row(who.id, newer, { position: 999, seq: now - 5000, finished: true });
  await row(guest, older, { position: 300, seq: now - 9000, finished: true });
  await row(who.id, older, { position: 400, seq: now });
  await row(who.id, onlyAccount, { position: 500, seq: now });
  await row(guest, removed, { position: 600, seq: now - 60_000 });
  await span(who.id, "remove", [0, now - 30_000, [removed]]);
  const answers = await Promise.all([1, 2, 3, 4, 5].map(() => merge(who, ticket)));
  assert.equal(
    answers
      .map((x) => Number(x.moved))
      .sort()
      .join(),
    "0,0,0,0,3",
    "five at once move each row once",
  );
  assert.deepEqual(await rows(who.id), {
    [onlyGuest]: [100, false],
    [newer]: [200, true],
    [older]: [400, true],
    [onlyAccount]: [500, false],
  });
  assert.deepEqual(await rows(guest), {});
  await row(guest, onlyGuest, { position: 150, seq: now + 1000 });
  assert.deepEqual(
    await merge(who, ticket),
    { moved: 1, state: "joined" },
    "what came late may be moved by a second call",
  );
  assert.deepEqual((await rows(who.id))[onlyGuest], [150, false]);
});

test("200 random pairs of guest and account: every joined place equals the written rule", async () => {
  const who = await newAccount();
  const { ticket } = await ticketFor();
  const guest = open(ticket).viewer;
  const base = Date.now() - 1_000_000;
  /** @type {Record<string, [number, boolean]>} */
  const want = {};
  const pick = () => ({
    position: Math.floor(Math.random() * 90_000),
    seq: base + Math.floor(Math.random() * 1000),
    finished: Math.random() < 0.3,
  });
  for (let i = 0; i < 200; i++) {
    const episode = uuid();
    const kept = [guest, who.id].filter(() => Math.random() < 0.7).map((id) => ({ id, ...pick() }));
    for (const { id, ...place } of kept) await row(id, episode, place);
    // The newest place wins, the account's own when both are from the same moment; finished stays finished.
    const [last] = kept.toReversed().sort((x, y) => y.seq - x.seq);
    if (last) want[episode] = [last.position, kept.some((x) => x.finished)];
  }
  await merge(who, ticket);
  assert.deepEqual(await rows(who.id), want);
  assert.deepEqual(await rows(guest), {});
});

test("a guest history joins one account only; a joined ticket comes back as a new guest; a paused account takes nothing until the pause ends", async () => {
  const [a, b, paused] = [await newAccount(), await newAccount(), await newAccount()];
  const { ticket } = await ticketFor();
  const guest = open(ticket).viewer;
  await row(guest, uuid(), { position: 1, seq: Date.now() });
  assert.deepEqual(await merge(a, ticket), { moved: 1, state: "joined" });
  await row(guest, uuid(), { position: 1, seq: Date.now() });
  assert.deepEqual(await merge(b, ticket), { moved: 0, state: "taken" });
  assert.equal(Object.keys(await rows(b.id)).length, 0);
  assert.notEqual(
    open((await ticketFor({ ticket })).ticket).viewer,
    guest,
    "the next person on this phone starts with a fresh id",
  );
  const other = await ticketFor();
  await row(open(other.ticket).viewer, uuid(), { position: 1, seq: Date.now() });
  await span(paused.id, "pause", [0, FOREVER]);
  assert.deepEqual(await merge(paused, other.ticket), { moved: 0, state: "paused" });
  assert.equal(Object.keys(await rows(paused.id)).length, 0);
  const { viewer } = open(other.ticket);
  assert.equal(Object.keys(await rows(viewer)).length, 1, "nothing is thrown away");
  await admin.query("update app.watch_spans set until_ms = 1 where viewer_id = $1", [paused.id]);
  assert.deepEqual(await merge(paused, other.ticket), { moved: 1, state: "joined" });
});

test("a merge needs a live session and a real guest ticket, and takes nobody else's history", async () => {
  const [a, b] = [await newAccount(), await newAccount()];
  const { ticket } = await ticketFor();
  await row(open(ticket).viewer, uuid(), { position: 1, seq: Date.now() });
  assert.deepEqual(await refusal(await post("/api/v1/viewer/merge", { ticket })), [
    401,
    "NOT_AUTHENTICATED",
  ]);
  assert.deepEqual(await refusal(await post("/api/v1/viewer/merge", { who: a })), [
    401,
    "TICKET_INVALID",
  ]);
  await row(b.id, uuid(), { position: 1, seq: Date.now() });
  const theirs = await ticketFor({ who: b });
  assert.deepEqual(
    await refusal(await post("/api/v1/viewer/merge", { who: a, ticket: theirs.ticket })),
    [401, "TICKET_INVALID"],
    "a member's ticket cannot be merged",
  );
  assert.equal(Object.keys(await rows(b.id)).length, 1);
  await admin.query("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [a.id]);
  assert.deepEqual(await refusal(await post("/api/v1/viewer/merge", { who: a, ticket })), [
    401,
    "SESSION_EXPIRED",
  ]);
  assert.equal(Object.keys(await rows(open(ticket).viewer)).length, 1);
});
