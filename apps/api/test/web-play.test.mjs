// VD-322.01, .04 and .19: the player of the web page in real browsers, with packages as our converter makes them. The engines of
// this machine play; the names of the others are printed.
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { test } from "node:test";
import { engines, SIZES } from "../../../db/test/web-browser.ts";
import { packageOf, place } from "../../../db/test/web-clips.ts";
import { webDrama } from "../../../db/test/web-lab.ts";
import { freeUrl, host, openSite } from "../../../db/test/web-site.ts";
import { inTurn, readable, visit } from "../../../db/test/web-visit.ts";

/** @typedef {import("../../../db/test/web-visit.ts").Arrival} Arrival */
/** @typedef {Arrival & { package: string, seconds: number }} Play */
/** @typedef {Arrival & { number: number, package: string, second: number }} Link */
const ENGINES = await engines();
const site = await openSite();

/** Ten packages of ten lengths and four picture rates. */
const rates = ["24", "25", "30", "15"];
const lengths = [2, 3, 4, 5, 6, 2.5, 3.5, 4.5, 5.5, 6.5];
const made = await inTurn([...lengths.entries()], 2, async ([i, seconds]) => ({
  seconds,
  folder: await packageOf(`p${i}`, { seconds, rate: rates[i % 4] ?? "25" }),
}));
const short = made[0]?.folder ?? "";
/** @param {string} folder */
async function filesOf(folder) {
  const all = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = all.filter((one) => one.isFile());
  return files.map((one) => `${one.parentPath.slice(folder.length)}/${one.name}`).sort();
}

/** One package to its end with sound; what comes back is every file it asked for. @param {Play} play */
const playsOut = (play) =>
  visit(play, async (seen) => {
    await seen.play();
    const end = await seen.first("ended");
    assert.ok(Math.abs(end.second - play.seconds) < 0.2, `${end.second} of ${play.seconds} s`);
    assert.ok(end.sound > 1000 && !end.muted, `${end.sound} bytes of sound`);
    assert.deepEqual(seen.faults, []);
    return seen.askedFor(play.package).map((line) => line.replace(/ .*\/[0-9a-f]{32}/u, " "));
  });

/** Each episode in every engine here, at both sizes. @param {{ code: string, package: string }[]} episodes */
function playsOf(episodes) {
  /** @type {Play[]} */
  const plays = [];
  for (const engine of ENGINES)
    for (const size of [SIZES.android, SIZES.desktop])
      for (const [i, e] of episodes.entries()) {
        const at = `${site.url}/s/${e.code}`;
        plays.push({ engine, size, at, package: e.package, seconds: made[i]?.seconds ?? 0 });
      }
  return plays;
}

test("VD-322.01 ten packages play to their end with sound in every engine here at phone and desktop size, from the files the converter made and no others", async () => {
  const dramas = [await webDrama({ released: 5 }), await webDrama({ released: 5 })];
  const episodes = dramas.flatMap(({ id, episodes }) => episodes.map((e) => ({ ...e, drama: id })));
  await Promise.all(episodes.map((e, i) => place(made[i]?.folder ?? "", e.drama, e.package)));
  const plays = playsOf(episodes);
  const asked = await inTurn(plays, 5, playsOut);
  assert.equal(asked.length, ENGINES.length * 20);
  const own = await Promise.all(made.map(({ folder }) => filesOf(folder)));
  for (const [i, lines] of asked.entries())
    for (const line of lines) {
      const [status, file = ""] = line.split(" ");
      assert.equal(status, "200", line);
      assert.equal(own[i % 10]?.includes(file), true, `the converter made no ${file}`);
    }
  for (const [i, e] of episodes.entries())
    assert.deepEqual(await filesOf(`${site.folder}/p/${e.drama}/${e.package}`), own[i]);
});

/** @param {Link} link */
const opensRight = (link) =>
  visit(link, async (seen) => {
    const first = await seen.play();
    assert.match(first.line, new RegExp(`^Episode ${link.number}\\b`, "u"), link.at);
    const late = first.second - link.second;
    assert.ok(late >= 0 && late < 1, `began at ${first.second}, ${link.at}`);
    assert.deepEqual(seen.askedFor("/api/v1/auth"), [], "nobody is asked who he is");
    assert.deepEqual(seen.askedFor("/api/v1/viewer"), []);
    return seen.askedFor(link.package).length > 0;
  });

test("VD-322.04 a hundred links to episodes 1 to 5 open the right episode at the right second", async () => {
  const drama = await webDrama({ released: 8 });
  const long = await packageOf("long", { seconds: 24 });
  await Promise.all(drama.episodes.map((e) => place(long, drama.id, e.package)));
  /** @type {Link[]} */
  const links = [];
  for (const engine of ENGINES)
    for (const e of drama.episodes.slice(0, 5))
      for (let second = 0; second < 20; second += 1) {
        const at = `${site.url}/s/${e.code}?t=${second}`;
        links.push({ ...e, engine, size: SIZES.android, at, second });
      }
  const right = await inTurn(links, 5, opensRight);
  assert.deepEqual(right, Array(100 * ENGINES.length).fill(true));
});

test("VD-322.04 from the link to episode 1 the five free ones play in order, with no question about an account or an app between them", async () => {
  const drama = await webDrama({ released: 8 });
  await Promise.all(drama.episodes.map((e) => place(short, drama.id, e.package)));
  const at = `${site.url}/s/${drama.code}`;
  for (const engine of ENGINES)
    await visit({ engine, size: SIZES.android, at }, async (seen) => {
      await seen.play();
      const [first = ""] = await seen.cards();
      const played = (await seen.heard()).filter(({ name }) => name === "playing");
      const lines = played.map(({ line }) => line.slice(0, 9));
      assert.deepEqual(lines, ["Episode 1", "Episode 2", "Episode 3", "Episode 4", "Episode 5"]);
      assert.match(first, /^Episode 6 is locked/u, "the first card is the lock of episode 6");
      assert.deepEqual(seen.faults, []);
    });
});

test("VD-322.19 our page plays ten of ten from a video host of another name; a foreign page reads none of those files by script", async () => {
  const apart = await openSite({ apart: true });
  const edge = apart.env.EDGE_BASE_URL ?? "";
  assert.notEqual(apart.url, edge);
  const drama = await webDrama({ released: 5 });
  await Promise.all(drama.episodes.map((e) => place(short, drama.id, e.package)));
  const foreign = await freeUrl();
  await host(foreign, (_, res) => {
    res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>Other</title>");
  });
  for (const engine of ENGINES) {
    const size = SIZES.desktop;
    const plays = [...drama.episodes, ...drama.episodes].map((e) => ({
      engine,
      size,
      at: `${apart.url}/s/${e.code}`,
      package: e.package,
      seconds: 2,
    }));
    assert.equal((await inTurn(plays, 5, playsOut)).length, 10);
    const files = await visit(
      { engine, size, at: `${apart.url}/s/${drama.code}` },
      async (seen) => {
        await seen.play();
        return seen.askedFor("/t/").map((line) => edge + (line.split(" ")[2] ?? ""));
      },
    );
    assert.ok(files.length >= 4, "lists, header and a segment");
    const read = await visit({ engine, size, at: foreign }, ({ page }) => readable(page, files));
    assert.equal(read, 0, "no byte of a file is in the hands of the other page");
  }
});
