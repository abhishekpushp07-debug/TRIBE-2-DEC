// VD-913.09: our database is away, then our API: the page still opens at once with the last picture, and says what the watcher at
// another supplier sees. VD-913.07: what that watcher gives to whom.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { pageLab } from "./live-browser.ts";
import { edgeAt, mute, videoAt } from "./live-doubles.ts";
import { CROWD, crowd, feed, tell } from "./live-lab.ts";
import { askWatcher, givePicture, passFor, startWatcher } from "./live-watcher.ts";
import { gate } from "./outbox-kit.ts";

const [edgePort, watcherPort, pagesPort] = [await freePort(), await freePort(), await freePort()];
const edge = edgeAt(edgePort);
const watcher = `http://127.0.0.1:${watcherPort}`;
const lab = await pageLab("live_away", pagesPort, { env: edge, watcher });
const { db, api, twin, step, origin, phone, open, close } = lab;
after(close);

/** Opens the page without us and checks what it shows. @param {import("playwright").Page} page @param {{ lost: string, outside: RegExp, verdict: string }} seen */
async function opensWithout(page, { lost, outside, verdict }) {
  const away = page.locator(".away");
  const started = Date.now();
  await page.reload();
  await away.waitFor();
  const ms = Date.now() - started;
  assert.ok(ms < 2000, `without ${lost} it opened in ${ms} ms`);
  const last = /^Our API gives no answer\. This is the picture of \d\d:\d\d, \d+ s ago\.$/;
  assert.match(await away.innerText(), last);
  const viewers = '[data-figure="viewers"]';
  const figure = await page.locator(`${viewers} strong`).innerText();
  assert.equal(figure, String(CROWD.viewers), lost);
  for (const age of [".away", `${viewers} small`]) {
    const colour = await page.evaluate(`getComputedStyle(document.querySelector('${age}')).color`);
    assert.equal(colour, "rgb(255, 141, 149)", `${age} is red`);
  }
  await page.getByText(outside).waitFor();
  assert.equal(await page.locator("h1").innerText(), verdict);
}
/** What the watcher sees of an API that is away while the video supplier still plays. */
const PLAYS = {
  outside: /^From outside videos still begin, but our API gives no answer/,
  verdict: "Some people cannot watch well",
};

test("with our database away, then our API: the page opens within two seconds with the last picture, its age in red, and the watcher's own play", async (t) => {
  const door = await gate(t, db.urls.app_user);
  const behind = (await twin({ DATABASE_URL: door.url })).api;
  api.url = behind.url; // the pages ask the one behind the door
  const video = await videoAt(t, db, edge);
  const list = `${behind.url}/api/v1/public/dramas/${video.drama}/episodes`;
  await startWatcher(t, { port: watcherPort, origin, page: list, everyMs: 250 });
  await Promise.all([feed(db, crowd()), tell(db, [8000, 16, 0])]);
  await step();
  const page = await open(await phone((await db.staff("senior")).token));
  await page.getByText(/^From outside a video begins: [\d.]+ s · \d+ s ago$/).waitFor();
  assert.equal(await page.locator(".away").isVisible(), false);

  door.shut(); // our API still has the drama's public page: whoever comes from outside can watch
  const begins = { outside: /^From outside a video begins: /, verdict: "People can watch" };
  await opensWithout(page, { lost: "our database", ...begins });
  door.open();
  await page.locator(".away").waitFor({ state: "hidden" }); // and it comes back by itself
  await behind.stop();
  await opensWithout(page, { lost: "our API", ...PLAYS });
  api.url = await mute(t);
  await opensWithout(page, { lost: "a word from our API", ...PLAYS });
  await video.close();
  await page.getByText(/^From outside no video begins/).waitFor();
  assert.equal(await page.locator("h1").innerText(), "People cannot watch");
});

test("the watcher takes signed pictures only and keeps the newest; a good pass alone sees it, and whether a video plays anybody does", async (t) => {
  const url = await startWatcher(t);
  const stranger = "another-key-of-thirty-two-letters-00";
  assert.equal(await givePicture(url, "2026-12-22T02:14:00Z"), 204);
  assert.equal(await givePicture(url, "2026-12-22T02:13:00Z"), 204);
  assert.equal(await givePicture(url, "2026-12-22T02:15:00Z", stranger), 403);
  const good = await askWatcher(url, passFor(60));
  assert.equal(good.said.picture?.now, "2026-12-22T02:14:00Z", "the newest that our worker signed");
  assert.equal(good.origin, "https://staff.example");
  const longer = passFor(60).replace(/^\d+/, "99999999999");
  for (const bad of ["", "x", passFor(-1), passFor(60, stranger), longer])
    assert.equal((await askWatcher(url, bad)).said.picture, null, bad);
  const { played } = (await askWatcher(url, "")).said;
  assert.deepEqual([played?.api, played?.video], [false, false]);
  const long = { method: "PUT", body: "x".repeat(600 * 1024) };
  assert.equal((await fetch(`${url}/picture`, long)).status, 413);
  assert.equal((await fetch(`${url}/live`, { method: "POST", body: "no json" })).status, 400);
  assert.equal((await fetch(`${url}/anything`)).status, 404);
});
