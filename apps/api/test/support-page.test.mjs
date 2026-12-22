// VD-117.12 (plan 07): support opens one page for a case and reads what the person was given, watched and lost. It holds no
// number and nobody else, and every opening leaves its line.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";

/** @typedef {import("../../../db/test/safety-kit.ts").Drama} Drama */
const { db, call, close } = await served("support");
after(close);

/** A grant as the platform writes it. @param {string} who @param {Drama} drama @param {{ source?: string, episode?: number, from?: string, until?: string }} [terms] */
async function give(who, drama, { source = "promo", episode, from = "0", until } = {}) {
  const [row] = await db.worker(
    `insert into app.grants (account_id, drama_id, episode_id, source, source_key, why, valid_from, valid_until)
     values ($1, $2, $3, $4, gen_random_uuid()::text, 'given', now() + $5::interval, now() + $6::interval) returning id`,
    [who, drama.id, drama.episodes[(episode ?? 0) - 1] ?? null, source, from, until ?? null],
  );
  return String(row?.id);
}
/** @param {string} id @param {string} change @param {string} why */
const move = (id, change, why) =>
  db.worker(`update app.grants set ${change}, why = $2 where id = $1`, [id, why]);
/** @param {string} who @param {Drama} drama @param {number[]} numbers */
const watch = (who, drama, numbers) =>
  db.admin(
    `insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq)
     select $1, id, 1000, true, 1700000000000 + number from app.episodes where drama_id = $2 and number = any($3)`,
    [who, drama.id, numbers],
  );
const GONE = "revoked_at = now()";

/** What a person asks support, what lies behind it, and the one right answer. */
/** @type {[string, (who: string, drama: Drama) => Promise<unknown>, string][]} */
const CASES = [
  ["my code opens nothing", (who, d) => give(who, d, { from: "1 day" }), "promo later"],
  [
    "it was open last week",
    (who, d) => give(who, d, { from: "-9 days", until: "-1 day" }),
    "promo ended",
  ],
  [
    "I paid and it is shut",
    async (who, d) => move(await give(who, d, { source: "purchase" }), GONE, "refund"),
    "purchase taken_back (refund)",
  ],
  ["only one episode opens", (who, d) => give(who, d, { episode: 6 }), "promo 6 open"],
  [
    "I had two and one is gone",
    async (who, d) => {
      await give(who, d);
      await move(await give(who, d, { source: "purchase" }), GONE, "chargeback");
    },
    "promo open, purchase taken_back (chargeback)",
  ],
  ["where is my access?", () => Promise.resolve(), "nothing was given"],
  [
    "when does it end now?",
    async (who, d) =>
      move(
        await give(who, d, { until: "1 day" }),
        "valid_until = now() + interval '9 days'",
        "longer",
      ),
    "promo open for 9 days (longer)",
  ],
  [
    "I never watched it, I want my money back",
    async (who, d) => {
      await give(who, d, { source: "purchase" });
      await watch(who, d, [1, 6, 7]);
    },
    "purchase open, watched 1 6 7",
  ],
  [
    "it was shut and open again",
    async (who, d) => {
      const id = await give(who, d);
      await move(id, GONE, "mistake");
      await move(id, "revoked_at = null", "put right");
    },
    "promo open (mistake, put right)",
  ],
  [
    "the drama is away",
    async (who, d) => move(await give(who, d), GONE, "drama removed"),
    "promo taken_back (drama removed)",
  ],
];

/** The answer to a question, read from the page and from nothing else. @param {Record<string, unknown>} page */
function told(page) {
  const said = rowsOf(page.grants).map((g) => {
    const lines = rowsOf(g.lines)
      .map((line) => String(line.why))
      .filter((why) => why !== "given");
    const longer = lines.includes("longer");
    const days = Math.round((Date.parse(String(g.until)) - Date.now()) / 86_400_000);
    const watched = rowsOf(g.watched).map((e) => String(e.number));
    return [
      [g.source, g.episode, g.state, ...(longer ? [`for ${days} days`] : [])].filter(Boolean),
      lines.length > 0 ? [`(${lines.join(", ")})`] : [],
    ]
      .flat()
      .join(" ")
      .concat(watched.length > 0 ? `, watched ${watched.join(" ")}` : "");
  });
  return said.length === 0 ? "nothing was given" : said.toSorted().join(", ");
}

/** A person with a number who writes to support. @param {string} text @param {number} i */
async function asks(text, i) {
  const who = await db.person();
  const number = `+9198000000${String(i).padStart(2, "0")} sealed`;
  await db.admin("update app.accounts set phone_sealed = $2 where id = $1", [who.id, number]);
  const c = await db.report(who.id, "other", { kind: "account", who: who.id, text });
  return { who, number, id: String(c.id) };
}

test("VD-117.12 ten questions are answered from the page alone; no number, nobody else, one line for each opening", async () => {
  const staff = await db.staff("reviewer");
  const drama = await db.drama(8, 8);
  const other = await db.person();
  const others = await give(other.id, drama, { source: "staff" });
  await watch(other.id, drama, [1, 2, 3]);
  /** @type {[string, string][]} */
  const answers = [];
  for (const [i, [text, seed, right]] of CASES.entries()) {
    const { who, number, id } = await asks(text, i);
    await seed(who.id, drama);
    const page = await call(`GET /staff/cases/${id}/access`, null, staff);
    assert.equal(page.status, 200, text);
    assert.equal(page.cache, "no-store");
    answers.push([told(page.body), right]);
    const all = JSON.stringify(page.body);
    for (const secret of [number, "+91", "98000000", other.id, others, "phone", "pin_"])
      assert.equal(all.includes(secret), false, secret);
    const lines =
      "select act, subject, reason from app.staff_log where case_id = $1 and staff_id = $2";
    assert.deepEqual(await db.admin(lines, [id, staff.id]), [
      { act: "access.read", subject: who.id, reason: "other" },
    ]);
  }
  assert.deepEqual(
    answers.map(([said]) => said),
    answers.map(([, right]) => right),
  );
});

test("VD-117.12 the page opens to who may read the case, and to a case with one person behind it", async () => {
  const drama = await db.drama(8, 8);
  const { who, id } = await asks("my code", 90);
  await give(who.id, drama);
  const [reviewer, admin, child] = [
    await db.staff("reviewer"),
    await db.staff("admin"),
    await db.staff("child_safety"),
  ];
  const route = `GET /staff/cases/${id}/access`;
  assert.equal((await call(route)).status, 401);
  assert.equal((await call(route, null, who)).status, 404, "the app's own session");
  assert.equal((await call(route, null, admin)).status, 403);
  assert.equal((await call(route, null, child)).status, 404, "not a case about a child");
  const about = await db.report(drama.id, "violence", { who: who.id });
  for (const wrong of [String(about.id), "x", drama.id])
    assert.equal(
      (await call(`GET /staff/cases/${wrong}/access`, null, reviewer)).status,
      404,
      wrong,
    );
  const letter = await db.report(drama.id, "other", { kind: "service", who: who.id });
  const page = await call(`GET /staff/cases/${String(letter.id)}/access`, null, reviewer);
  assert.equal(told(page.body), "promo open", "a letter to the service has its writer behind it");
  const own = await db.report(reviewer.id, "other", { kind: "account", who: who.id });
  const mine = await call(`GET /staff/cases/${String(own.id)}/access`, null, reviewer);
  assert.equal(mine.status, 403, "nobody looks after their own");
});
