// VD-501, VD-502 and VD-704: what a phone may say, what is kept of it, and what it hears back.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  api,
  creator,
  drama,
  ep,
  ticket,
  beacon,
  send,
  events,
  state,
} from "../../../db/test/beacon-lab.ts";
import {
  admin,
  newDrama,
  ms,
  wait,
  uuid,
  rowsOf,
  read,
  refusal,
} from "../../../db/test/drama-lab.ts";

const INDIA = { "cloudfront-viewer-country": "IN", "cloudfront-viewer-country-region": "UP" };

test("a call is stored with the ticket's viewer, the state from the edge and the phone's own words", async () => {
  const viewer = uuid();
  const two = [
    beacon({ share: "Ab3dEf7h", cover: 2, first: "share", watched: 2500 }),
    beacon({ episode: ep(2), start: undefined, quality: 270 }),
  ];
  const r = await send(ticket(viewer), two, { headers: INDIA });
  assert.equal(r.status, 200);
  assert.deepEqual(await read(r), {
    accepted: 2,
    late: 0,
    dropped: 0,
    reasons: {},
    stop: [],
    every: 30,
  });
  const rows = await events(viewer);
  const said = ["share", "cover", "first", "start_ms", "watched_ms", "played_ms", "quality"];
  assert.deepEqual(
    rows.map((/** @type {any} */ x) => said.map((field) => x[field])),
    [
      ["Ab3dEf7h", 2, "share", 300, 2500, 5000, 540],
      [null, null, "feed", null, 5000, 5000, 270],
    ],
  );
  for (const x of rows)
    assert.deepEqual(
      [x.region, x.app, x.net, x.phone, x.supplier],
      ["UP", "1.4.0", "4g", "mid", "cloudfront"],
      "said once per call, stored on every row",
    );
});

test("the same call carries rare signals and the cards that were shown", async () => {
  const viewer = uuid();
  const signals = [
    { id: uuid(), kind: "wall_seen", drama: drama.id, episode: ep(6), at: Date.now() },
    { id: uuid(), kind: "comments_opened", drama: drama.id, at: Date.now() },
  ];
  const shown = [
    { drama: drama.id, place: 0, cover: 2 },
    { drama: uuid(), place: 1 },
  ];
  const cards = { id: uuid(), at: Date.now(), list: "v7", shown };
  const r = await send(ticket(viewer), [], { signals, cards });
  assert.equal((await read(r)).accepted, 3);
  const stored = await rowsOf(
    "select kind, episode_id from app.watch_signals where viewer_id = $1 order by kind",
    [viewer],
  );
  assert.deepEqual(
    stored.map((/** @type {any} */ x) => [x.kind, x.episode_id]),
    [
      ["comments_opened", null],
      ["wall_seen", ep(6)],
    ],
  );
  const [row] = await rowsOf(
    "select list, dramas, places, covers from app.watch_cards where viewer_id = $1",
    [viewer],
  );
  assert.deepEqual(
    [row.list, row.dramas.length, row.places, row.covers],
    ["v7", 2, [0, 1], [2, null]],
  );
});

test("words the server does not know become 'other', and nothing that names a person is kept", async () => {
  const viewer = uuid();
  const strange = await send(ticket(viewer), [beacon()], {
    app: "1.4.0 of Asha",
    net: "satellite",
    phone: "x".repeat(300),
    supplier: "me",
    name: "Asha",
    headers: { ...INDIA, "cloudfront-viewer-country": "NP" },
  });
  assert.equal((await read(strange)).accepted, 1);
  const [row] = await events(viewer);
  assert.deepEqual(
    [row.region, row.app, row.net, row.phone, row.supplier],
    ["unknown", null, "other", "other", "other"],
  );
  assert.ok(!api.logs.join("\n").includes("Asha"));
});

test("who may send: a live ticket, guest or member, and nobody else; an ended ticket still covers what was watched before its end", async () => {
  const now = Math.floor(Date.now() / 1000);
  const viewer = uuid();
  const ended = (/** @type {number} */ ago) => ticket(viewer, { expires: now - ago });
  assert.deepEqual(await refusal(await send("", [beacon()])), [401, "TICKET_INVALID"]);
  assert.deepEqual(await refusal(await send(ended(1), [beacon()])), [401, "TICKET_INVALID"]);
  assert.deepEqual(await refusal(await send(ticket().replace(/^./u, "Z"), [beacon()])), [
    401,
    "TICKET_INVALID",
  ]);
  assert.equal(
    (await send(ticket(creator.id, { member: true }), [beacon()])).status,
    200,
    "a member's beacon needs no session lookup",
  );
  const two = [beacon({ at: Date.now() - 2 * 3_600_000 }), beacon()];
  assert.deepEqual(await read(await send(ended(3600), two)), {
    accepted: 1,
    late: 0,
    dropped: 1,
    reasons: { ticket: 1 },
    stop: [],
    every: 30,
  });
  assert.deepEqual(
    await refusal(await send(ended(9 * 86_400), [beacon({ at: Date.now() - 86_400_000 })])),
    [401, "TICKET_INVALID"],
  );
});

test("a wrong phone clock: the time is corrected by the send time and is never in the future", async () => {
  for (const off of [86_400_000, -86_400_000]) {
    const viewer = uuid();
    const phone = Date.now() + off;
    await send(
      ticket(viewer),
      [beacon({ at: phone - 60_000 }), beacon({ at: phone + 3_600_000 })],
      { sent: phone },
    );
    const rows = (await events(viewer)).sort(
      (/** @type {any} */ a, /** @type {any} */ b) => a.happened - b.happened,
    );
    assert.ok(Math.abs(rows[0].happened - (Date.now() - 60_000)) < 2000, `clock off by ${off}`);
    assert.ok(
      Math.abs(rows[1].happened - Date.now()) < 2000 && ms(rows[1].happened) <= Date.now(),
      "dated after its own send time: now",
    );
  }
});

test("a record older than 7 days still moves the place, changes no number, and is said to be late", async () => {
  const viewer = uuid();
  const r = await read(
    await send(ticket(viewer), [
      beacon({ at: Date.now() - 8 * 86_400_000 }),
      beacon({ at: Date.now() - 6 * 86_400_000, episode: ep(2) }),
    ]),
  );
  assert.deepEqual(r, { accepted: 2, late: 1, dropped: 0, reasons: {}, stop: [], every: 30 });
  assert.equal((await events(viewer)).length, 1);
  assert.equal((await state(viewer)).length, 2);
});

test("the answer tells a phone to stop an episode that was taken down, and only that one, in under 10 seconds", async () => {
  const other = await newDrama(creator.id, { released: 6 });
  const text = ticket();
  const [a, b] = other.episodes;
  const say = async () =>
    (
      await read(
        await send(text, [
          beacon({ episode: a.id }),
          beacon({ episode: b.id }),
          beacon({ episode: uuid() }),
        ]),
      )
    ).stop;
  assert.deepEqual(await say(), []);
  /** @param {string[]} want */
  const until = async (want) => {
    const from = performance.now();
    while (JSON.stringify((await say()).sort()) !== JSON.stringify([...want].sort())) {
      assert.ok(performance.now() - from < 10_000, "within 10 s");
      await wait(1000);
    }
  };
  await admin.query("update app.episodes set state = 'hidden' where id = $1", [a.id]);
  await until([a.id]);
  await admin.query("update app.episodes set state = 'published' where id = $1", [a.id]);
  await until([]);
  await admin.query("update app.dramas set held = true where id = $1", [other.id]);
  await until([a.id, b.id]);
});
