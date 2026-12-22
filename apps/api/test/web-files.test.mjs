// VD-322.02 and .19: the files of a package as a web page and a TV read them: with the token in the path, at both suppliers, for
// our own pages and for nobody else's.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ask, wait } from "../../../db/test/drama-lab.ts";
import { edgeEnv, openDouble, putFiles, store, SUPPLIERS } from "../../../db/test/edge-lab.ts";
import { KINDS, PAGE, toldIn, WEB, webApi, webDrama } from "../../../db/test/web-lab.ts";

/** @param {(typeof SUPPLIERS)[number]} supplier */
async function site(supplier) {
  const env = { ...(await edgeEnv(supplier)), ...WEB };
  const edge = await openDouble(env);
  const api = await webApi(env);
  const drama = await webDrama();
  await putFiles({ id: drama.id, episodes: drama.episodes });
  const page = await ask(api, `GET ${PAGE}${drama.code}`);
  return { edge, drama, told: toldIn(await page.text()) };
}
/** @param {string} address */
const status = async (address) => (await fetch(address)).status;

for (const supplier of SUPPLIERS)
  test(`VD-322.02 ${supplier}: playlist, header, segment and captions open by their relative names with the token in the path, and none without it`, async () => {
    const { edge, drama, told } = await site(supplier);
    assert.equal(told.episodes.length, 8);
    /** @type {number[][]} */
    const seen = [[], [], [], []];
    for (const { play } of told.episodes.slice(0, 5)) {
      assert.equal(play.query, "", "nothing has to be added to a file's address");
      const list = new URL(play.file, play.base).href;
      for (const name of KINDS) {
        const file = new URL(name, list).href;
        const { pathname } = new URL(file);
        const bare = pathname.slice(pathname.indexOf("/p/"));
        const other = file.replace(play.base.split("/").at(-2), drama.episodes[6]?.package ?? "");
        const forged = file.replace(/[\w-]{43}/u, "A".repeat(43));
        const asked = [file, edge.url + bare, other, forged];
        for (const [i, address] of asked.entries()) seen[i]?.push(await status(address));
      }
    }
    const all = (/** @type {number} */ code) => Array.from({ length: 25 }, () => code);
    assert.deepEqual(seen, [all(200), all(403), all(403), all(403)]);
  });

test("VD-322.02 a path token opens its own folder until its end, and no trick path leaves the folder", async () => {
  assert.ok(
    existsSync(join(import.meta.dirname, "../../edge/path-form.ts")),
    "the edge has a check",
  );
  const { openPath } = await import("../../edge/path-form.ts");
  const text = "1766534400.3.0/p/drama/package/";
  const sign = (/** @type {string} */ said) => (said === text ? "t".repeat(43) : "f".repeat(43));
  const open = (/** @type {string} */ rest, now = 1_766_534_399) =>
    openPath(`/t/1766534400.3.0.${"t".repeat(43)}/${rest}`, now, sign);
  assert.deepEqual(open("p/drama/package/360/000.m4s"), {
    path: "/p/drama/package/360/000.m4s",
    number: null,
  });
  assert.equal(open("p/drama/package/360/000.m4s", 1_766_534_400), null, "it has ended");
  for (const trick of [
    "p/drama/other/360/000.m4s",
    "p/drama/package/../other/000.m4s",
    "p/drama/package/%2e%2e/other/000.m4s",
    "p/drama/package//000.m4s",
    String.raw`p/drama/package\000.m4s`,
    "c/drama/package/360.jpg",
    "p/drama/package/",
  ])
    assert.equal(open(trick), null, trick);
});

for (const supplier of SUPPLIERS)
  test(`VD-322.19 ${supplier}: 200, 206, 304, 403 and 410 name our own web origin and no other, whoever asks; a file is read from the store once`, async () => {
    const { edge, drama, told } = await site(supplier);
    const [{ play }] = told.episodes;
    const file = new URL("360/000.m4s", play.base).href;
    const cover = `${edge.url}/c/${drama.id}/${drama.cover}/360.jpg`;
    const reads = edge.stats.reads;
    /** @type {(address: string, headers?: Record<string, string>) => Promise<Response>} */
    const get = (address, headers = {}) => fetch(address, { headers });
    /** @type {string[]} */
    const seen = [];
    for (const origin of [WEB.WEB_ORIGIN, "https://elsewhere.example", "null"]) {
      const whole = await get(file, { origin });
      const etag = whole.headers.get("etag") ?? "";
      const answers = [
        whole,
        await get(file, { origin, range: "bytes=2-5" }),
        await get(file, { origin, "if-none-match": etag }),
        await get(file.replace(/[\w-]{43}/u, "A".repeat(43)), { origin }),
      ];
      for (const { status: code, headers } of answers) {
        assert.equal(headers.get("access-control-allow-origin"), WEB.WEB_ORIGIN, `${code}`);
        assert.equal(headers.get("vary"), null, "the answer is not kept once for each site");
      }
      seen.push(answers.map((one) => one.status).join(" "));
    }
    assert.deepEqual(
      seen,
      Array.from({ length: 3 }, () => "200 206 304 403"),
    );
    assert.equal(edge.stats.reads - reads, 1, "one copy of the file");
    assert.equal(await status(cover), 200);
    const line = JSON.stringify({ [`drama:${drama.id}`]: Math.floor(Date.now() / 1000) + 600 });
    await store.putJson("edge/blocked.json", line);
    const ends = Date.now() + 8_000;
    while ((await status(cover)) === 200 && Date.now() < ends) await wait(200);
    const gone = await get(cover, { origin: WEB.WEB_ORIGIN });
    assert.equal(gone.status, 410);
    assert.equal(gone.headers.get("access-control-allow-origin"), WEB.WEB_ORIGIN);
  });
