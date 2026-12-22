// VD-913.01, VD-913.04, VD-913.08, VD-913.10 in a real browser: the page as it is built, before the built API, on a phone of 360 dp.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { pageLab } from "./live-browser.ts";
import { CROWD, crowd, feed, plantOthers, spread, tell } from "./live-lab.ts";
import { member, PASSWORD } from "./staff-door.ts";

const lab = await pageLab("live_page", await freePort());
const { db, call, step, split, open, phone, origin, close } = lab;
after(close);
const TABLES = ["watch_events", "live_figures", "live_calls", "live_splits", "live_marks"];
beforeEach(() =>
  db.admin(`truncate ${TABLES.map((name) => `app.${name}`).join()}, app.spend_days`),
);
/** @typedef {import("playwright").Page} Page */
/** The lines of one tile. @param {Page} page @param {string} name */
const tile = async (page, name) =>
  (await page.locator(`[data-figure="${name}"]`).innerText()).split("\n");
const senior = async () => (await db.staff("senior")).token;
/** The crowd, the calls and a meter are measured: all but the queue and the orders have something to say. */
async function evening() {
  await Promise.all([feed(db, crowd()), tell(db, [8000, 16, 0])]);
  await db.worker(
    "insert into app.spend_days (day, item, spent_paise) values ((now() at time zone 'Asia/Kolkata')::date, 'delivery', 1300000)",
  );
  await step();
}

/** What each tile says of the crowd, the calls and the others that went in. @type {Record<string, (string | RegExp)[]>} */
const SAID = {
  viewers: [String(CROWD.viewers)],
  success: [`${CROWD.success}%`, "200 tries in the last minute"],
  start_p95: ["0.2 s", "slowest 5 in 100: 0.29 s"],
  stalls: [`${CROWD.stalls}%`],
  errors: ["0.2%", "8,000 calls in the last minute"],
  queue: ["7 min", /^\d+ jobs wait$/],
  orders: ["2", /^\d+ (min|h \d+ min) until the first is due$/],
  money: ["₹13,000"],
};

test("the page answers within ten seconds whether people can watch, and its nine figures are the nine that went in", async () => {
  await Promise.all([feed(db, crowd()), tell(db, [8000, 16, 0]), plantOthers(db)]);
  await step();
  const started = Date.now();
  const page = await open(await senior());
  assert.equal(await page.locator("h1").innerText(), "Some people cannot watch well");
  assert.ok(Date.now() - started < 10_000, "from the first press to the answer");
  const [room] = await db.admin(
    "select round(value, 2)::float8 || '%' as said from app.live_figures where figure = 'room'",
  );
  const said = Object.entries({ ...SAID, room: [String(room?.said)] });
  assert.deepEqual([await page.locator("[data-figure]").count(), said.length], [9, 9]);
  for (const [figure, facts] of said) {
    const lines = await tile(page, figure);
    for (const fact of facts)
      assert.ok(
        lines.some((line) => (fact instanceof RegExp ? fact.test(line) : line === fact)),
        `${figure}: ${lines.join(" | ")}`,
      );
    assert.match(lines.at(-1) ?? "", /^\d+ s ago$/, `${figure} says how old it is`);
  }
});

test("name, password and the code of the authenticator app open the page, and signing out closes it", async () => {
  await evening();
  const { who, name, boss, code } = await member(lab);
  const ask = { accountId: who.id, role: "senior", days: 30 };
  const { body } = await call("POST /staff/roles", ask, boss);
  const approve = `POST /staff/roles/${String(body.id)}/approve`;
  assert.equal((await call(approve, {}, await db.staff("admin"))).status, 200);
  const page = await phone();
  await page.goto(`${origin}/staff/`);
  const [button, answer] = [page.getByRole("button", { name: "Sign in" }), page.locator("h1")];
  const field = (/** @type {string} */ label) => page.getByLabel(label, { exact: true });
  await field("Name").fill(name);
  await field("Password").fill(PASSWORD);
  await field("Code from the authenticator app").fill("000000");
  await button.click();
  await page.getByText(/^These three do not fit together/).waitFor();
  assert.equal(await answer.isVisible(), false);
  await field("Code from the authenticator app").fill(code());
  await button.click();
  await answer.waitFor();
  assert.equal(await answer.innerText(), "Some people cannot watch well");
  await page.reload();
  await answer.waitFor();
  await page.getByRole("button", { name: "Sign out" }).click();
  await field("Name").waitFor();
  assert.equal(await answer.isVisible(), false);
  assert.equal(await page.evaluate("sessionStorage.staff ?? localStorage.pass ?? ''"), "");
});

/** What sticks out of the screen, or out of its own box. @param {Page} page */
const cut = (page) =>
  page.evaluate(`[...document.querySelectorAll("body *")]
    .filter((e) => e.checkVisibility() && !e.closest("svg"))
    .filter((e) => { const r = e.getBoundingClientRect(); return r.right > 360.5 || r.left < -0.5 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline"; })
    .map((e) => e.tagName + " " + e.textContent.slice(0, 40))`);
/** A phone whose owner reads at twice the text size, with the page open. */
async function doubled() {
  const page = await phone(await senior());
  const session = await page.context().newCDPSession(page);
  await session.send("Page.setFontSizes", { fontSizes: { standard: 32, fixed: 26 } });
  await open(page);
  assert.equal(await page.evaluate("getComputedStyle(document.documentElement).fontSize"), "32px");
  return page;
}
/** The time of day in India as a clock on the wall shows it, with the day before it when it is not today. @param {number} at */
function onTheWall(at) {
  const inIndia = (/** @type {number} */ ms) => new Date(ms + 330 * 60_000);
  const then = inIndia(at);
  const day = then.toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
  const time = then.toISOString().slice(11, 16);
  return then.getUTCDate() === inIndia(Date.now()).getUTCDate() ? time : `${day} ${time}`;
}

test("at 360 dp with twice the text size nothing is cut off, and a dead source is unknown since its moment beside eight right figures", async () => {
  await evening();
  const page = await doubled();
  assert.deepEqual(await cut(page), []);
  const tiles = await page.locator("[data-figure]").all();
  const names = await Promise.all(tiles.map((one) => one.getAttribute("data-figure").then(String)));
  assert.equal(names.length, 9);
  const right = new Map();
  for (const name of names) right.set(name, (await tile(page, name)).slice(0, -1));
  const died = Date.now() - 200 * 60_000;
  for (const dead of names) {
    const sources = dead === "start_p95" ? ["start_p50", "start_p95"] : [dead];
    const sql =
      "update app.live_figures set at = case when figure = any($1) then $2 else now() end";
    await db.admin(sql, [sources, new Date(died).toISOString()]);
    await open(page);
    for (const name of names) {
      const lines = await tile(page, name);
      if (name === dead)
        assert.deepEqual(lines.slice(1), ["unknown", `unknown since ${onTheWall(died)}`]);
      else assert.deepEqual(lines.slice(0, -1), right.get(name), `${name} without ${dead}`);
    }
    assert.deepEqual(await cut(page), []);
  }
});

test("the page speaks Hindi at one press, and nothing is cut off there either", async () => {
  await evening();
  const page = await doubled();
  await page.getByRole("button", { name: "हिन्दी" }).click();
  assert.equal(await page.locator("h1").innerText(), "कुछ लोग ठीक से नहीं देख पा रहे");
  assert.deepEqual(await cut(page), []);
  assert.doesNotMatch(
    await page.locator("main").innerText(),
    /[a-z]{4,}/i,
    "no English word is left",
  );
  await page.evaluate("document.querySelector('h1').style.width = '30rem'");
  assert.match(String(await cut(page)), /H1 कुछ लोग/, "the check sees what sticks out");
});

/** Plays that fail by chance: three in a thousand, and a third of those in the group. @param {(names: Record<string, string>) => boolean} hit */
const failing = (hit) => (/** @type {number} */ i, /** @type {Record<string, string>} */ names) => {
  const chance = (Math.imul(i + 1, 2_654_435_761) >>> 0) / 2 ** 32;
  return chance < (hit(names) ? 0.33 : 0.003);
};
/** 6,000 people of whom some fail, every fifth in the first drama. @param {[string, string][]} dramas the id and first episode of two @param {(names: Record<string, string>) => boolean} hit */
async function night(dramas, hit) {
  await db.admin("truncate app.watch_events, app.live_splits, app.live_figures");
  const of = (/** @type {number} */ i) =>
    dramas[Math.imul(i + 7, 40_503) % 5 === 0 ? 0 : 1] ?? ["", ""];
  const people = spread(6000, (i, names) => failing(hit)(i, { ...names, drama: of(i)[0] }));
  await feed(
    db,
    people.map((told, i) => ({ ...told, episode: of(i)[1] })),
  );
  await step();
  await split();
}
/** A script that only clicks: the bad figure, then what stands out, as long as something does. @param {Page} page */
async function findFault(page) {
  await open(page);
  await page.locator('[data-figure="success"][data-level="bad"]').click();
  let clicks = 1;
  const steps = page.locator(".path li");
  await steps.first().waitFor();
  const found = page.locator(".found button").first();
  while ((await found.count()) > 0) {
    await found.click();
    clicks += 1;
    await steps.nth(clicks - 1).waitFor();
  }
  return { clicks, names: (await steps.allInnerTexts()).slice(1) };
}
/** @type {[string[], (names: Record<string, string>, drama: string) => boolean][]} */
const FAULTS = [
  [
    ["Operator: vi", "App version: 1.4.2"],
    ({ carrier, app }) => carrier === "vi" && app === "1.4.2",
  ],
  [["Operator: vi"], ({ carrier }) => carrier === "vi"],
  [["App version: 1.4.2"], ({ app }) => app === "1.4.2"],
  [["State: UP"], ({ region }) => region === "UP"],
  [["Video supplier: bunny"], ({ supplier }) => supplier === "bunny"],
  [["Phone class: low"], ({ phone }) => phone === "low"],
  [["Drama: Planted drama"], (names, planted) => names.drama === planted],
];

test("a script that only clicks names each planted fault in three clicks at most, and in under two minutes", async () => {
  const page = await phone(await senior());
  const [planted, other] = [await db.drama(), await db.drama()];
  await db.admin("update app.dramas set title = 'Planted drama' where id = $1", [planted.id]);
  /** @type {[string, string][]} */
  const dramas = [
    [planted.id, String(planted.episodes[0])],
    [other.id, String(other.episodes[0])],
  ];
  for (const [names, isHit] of FAULTS) {
    const started = Date.now();
    await night(dramas, (own) => isHit(own, planted.id));
    const { clicks, names: said } = await findFault(page);
    assert.deepEqual(said.toSorted(), names.toSorted());
    assert.ok(clicks <= 3, `${clicks} clicks`);
    assert.ok(Date.now() - started < 120_000);
  }
});

test("200 marks within an hour stand on the line as one with their number, and tell who and what when pressed", async () => {
  await db.worker(
    `insert into app.live_marks (kind, what, who, at) select 'setting', 'setting ' || n, 'operator-' || n, now() - interval '58 minutes' + make_interval(secs => 17 * n)
       from generate_series(1, 200) n`,
  );
  await feed(db, [{}]);
  await step();
  const page = await open(await senior());
  const marks = page.locator(".marks > li");
  assert.equal(await marks.count(), 1);
  assert.match(await marks.innerText(), /^200\s/);
  assert.equal(await page.locator("rect").count(), 1, "one band on the line");
  await marks.locator("summary").click();
  const lines = await marks.locator("li").allInnerTexts();
  assert.equal(lines.length, 200);
  assert.match(String(lines[0]), /^\d\d:\d\d Setting: setting 200 · by operator-200$/);
  await db.worker("delete from app.live_marks where what not in ('setting 1', 'setting 200')");
  await open(page);
  assert.equal(await marks.count(), 2, "two that stand apart are two");
});
