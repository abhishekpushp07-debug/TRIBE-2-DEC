// VD-322.08, .09 and .14: the page behind a share link, as a chat robot, a viewer after a takedown and a hostile creator meet it.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { ask, asWorker } from "../../../db/test/drama-lab.ts";
import { edgeEnv, openDouble } from "../../../db/test/edge-lab.ts";
import { PAGE, WEB, webApi, webDrama } from "../../../db/test/web-lab.ts";

const BUILT = join(import.meta.dirname, "../dist/src/drama/web/page.js");
const ROBOTS = [
  "WhatsApp/2.24.6.77 A",
  "TelegramBot (like TwitterBot)",
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
];
const env = await edgeEnv("cloudfront");
/** @type {Awaited<ReturnType<typeof webApi>>} */
let api;
before(async () => {
  assert.equal(existsSync(BUILT), true, "the web page is built");
  await openDouble(env);
  api = await webApi(env);
});

/** @param {string} code @param {Record<string, string>} [headers] */
async function open(code, headers = {}) {
  const r = await ask(api, `GET ${PAGE}${code}`, { headers });
  return { status: r.status, headers: r.headers, text: await r.text() };
}
/** What a robot takes from the page: the text of each named line in its head. @param {string} text */
function read(text) {
  const found = [
    ...text.matchAll(/<meta (?:name|property)="(?<name>[^"]+)" content="(?<says>[^"]*)">/gu),
  ];
  return new Map(found.map(({ groups }) => [groups?.name ?? "", groups?.says ?? ""]));
}
/** Width and height out of the frame header of a JPEG. @param {Buffer} jpeg */
function sizeOf(jpeg) {
  const at = [0xc0, 0xc2].map((mark) => jpeg.indexOf(Buffer.from([0xff, mark]))).find((i) => i > 0);
  assert.ok(at !== undefined, "a picture");
  return [jpeg.readUInt16BE(at + 7), jpeg.readUInt16BE(at + 5)];
}

test("VD-322.08 WhatsApp, Telegram, Facebook and Google read title, wide cover, text and episode number of a Hindi and an English drama without a script", async () => {
  const hindi = { title: "गुमशुदा ख़त", synopsis: "एक चिट्ठी जो देर से पहुँची।", language: "hi" };
  const english = { title: "The Lost Letter", synopsis: "It came ten years late.", language: "en" };
  for (const [wanted, line] of /** @type {const} */ ([
    [hindi, "एपिसोड 3"],
    [english, "Episode 3"],
  ])) {
    const drama = await webDrama(wanted);
    const { code } = drama.episodes[2] ?? {};
    assert.ok(code !== undefined);
    const seen = await Promise.all(ROBOTS.map((name) => open(code, { "user-agent": name })));
    assert.equal(new Set(seen.map(({ text }) => text)).size, 1, "every robot gets the same bytes");
    const [first] = seen;
    assert.ok(first);
    assert.equal(first.status, 200);
    assert.match(first.headers.get("content-type") ?? "", /^text\/html/u);
    assert.ok(Buffer.byteLength(first.text) < 300_000, `${Buffer.byteLength(first.text)} bytes`);
    const says = read(first.text);
    assert.equal(says.get("og:title"), `${wanted.title} · ${line}`);
    assert.equal(says.get("og:description"), wanted.synopsis);
    assert.equal(says.get("description"), wanted.synopsis);
    assert.equal(says.get("og:url"), `${WEB.WEB_ORIGIN}/s/${code}`);
    assert.ok(first.text.includes(`<title>${wanted.title} · ${line} – Tribe</title>`));
    assert.ok(first.text.includes(`<html lang="${wanted.language}">`));
    const picture = await fetch(says.get("og:image") ?? "");
    assert.equal(picture.status, 200, "the robot can fetch the picture without a pass");
    assert.deepEqual(sizeOf(Buffer.from(await picture.arrayBuffer())), [1200, 630]);
    assert.deepEqual([says.get("og:image:width"), says.get("og:image:height")], ["1200", "630"]);
  }
});

test("VD-322.08 a UA16 drama shows a robot its words and no picture", async () => {
  const drama = await webDrama({ rating: "UA16", title: "Raat" });
  const { text } = await open(drama.episodes[0]?.code ?? "", { "user-agent": ROBOTS[0] ?? "" });
  const says = read(text);
  assert.equal(says.get("og:title"), "Raat · एपिसोड 1");
  assert.deepEqual(
    [...says.keys()].filter((name) => name.startsWith("og:image")),
    [],
  );
});

test("VD-322.09 a draft's code, a made-up code and a code of a wrong form are one 404 page, byte for byte", async () => {
  const draft = await webDrama({ state: "draft", released: 0, drafts: 6 });
  const codes = [draft.code || "4444444444", "0000000000", "3333333333", "not-a-code"];
  const seen = await Promise.all(codes.map((code) => open(code)));
  assert.deepEqual(
    seen.map(({ status }) => status),
    [404, 404, 404, 404],
  );
  assert.equal(new Set(seen.map(({ text }) => text)).size, 1);
});

test("VD-322.09 a removed drama answers 410 with its fixed reason, the same page for every code of it, and no cover, title or address", async () => {
  const drama = await webDrama({ title: "Secret Garden" });
  const codes = [drama.code, ...drama.episodes.map(({ code }) => code)];
  for (const code of codes) assert.equal((await open(code)).status, 200);
  await asWorker("update app.dramas set state = 'removed' where id = $1", [drama.id]);
  const ends = Date.now() + 8_000;
  const all = () => Promise.all(codes.map((code) => open(code)));
  let seen = await all();
  while (seen.some(({ status }) => status === 200) && Date.now() < ends) seen = await all();
  assert.deepEqual(new Set(seen.map(({ status }) => status)), new Set([410]));
  assert.equal(new Set(seen.map(({ text }) => text)).size, 1);
  const { text } = seen[0] ?? { text: "" };
  assert.match(text, /This drama was against our rules/u);
  for (const secret of ["Secret Garden", drama.cover, drama.id, "og:image"])
    assert.equal(text.includes(secret), false, secret);
});
