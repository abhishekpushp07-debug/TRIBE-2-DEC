// VD-713: what a file says about AI reaches the label and its case, and our own tag leads back from any copy to its episode.
import assert from "node:assert/strict";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { Task } from "../dist/src/media/task.js";
import { whose } from "../dist/src/media/whose.js";
import { marked } from "../dist/test/media/marked.js";
import { asWorker, clip, ffmpeg, openShop, run, save } from "../dist/test/media/shop.js";

const bench = await openShop("aifiles", dbs);
const { root, admin, pool, put, next, row, shop, at, url } = bench;

const TRAINED = "trainedAlgorithmicMedia";
const EDITED = "compositeWithTrainedAlgorithmicMedia";
/** @typedef {import("../dist/test/media/marked.js").Mark & { kind: import("../dist/test/media/marked.js").Container }} File */
/** @param {string} maker @param {import("../dist/test/media/marked.js").Way} way @returns {File[]} */
const sixOf = (maker, way) =>
  /** @type {const} */ (["mp4", "jpg", "png"]).flatMap((kind) =>
    [TRAINED, EDITED].map((source) => ({ kind, maker, way, source })),
  );
/** @type {File[]} */
const BY_AI = [
  ...sixOf("GPT-4o", "softwareAgent"),
  ...sixOf("Adobe Firefly", "claim_generator"),
  ...sixOf("Made with Google AI", "xmp"),
  { kind: "mp4", maker: "GPT-4o", way: "claim_generator_info", source: "compositeSynthetic" },
  // An editor opened the picture first: the tool that made the AI part is named, not the editor.
  { kind: "jpg", maker: "Adobe Firefly", way: "softwareAgent", source: EDITED, before: "Editor 9" },
];
const HUMAN =
  "digitalCapture computationalCapture compositeCapture negativeFilm print humanEdits minorHumanEdits algorithmicallyEnhanced softwareImage digitalCreation";
/** @type {File[]} */
const BY_HAND = HUMAN.split(" ").flatMap((source, n) => [
  { kind: n % 2 === 0 ? "mp4" : "png", maker: "Camera Z6", way: "claim_generator_info", source },
  { kind: "jpg", maker: "Photo Editor 2026", way: n % 2 === 0 ? "xmp" : "softwareAgent", source },
]);
const LABEL = `select d.ai_made, c.maker, c.category, c.decision from app.dramas d
  left join app.cases c on c.target_id = d.id where d.id = $1`;

/** The worker reads one marked file; answers the label of its drama and the case behind it. @param {File} about @param {number} n */
async function readIn({ kind, ...mark }, n) {
  const plain = await readFile(`${root}/plain.${kind}`);
  const file = await save(`${root}/marked-${n}.${kind}`, marked(kind, plain, mark));
  const s = await put(file, { kind: kind === "mp4" ? "episode" : "cover" });
  const job = await shop.jobs.claim(kind === "mp4" ? "long" : "quick");
  assert.equal(job?.asset.id, s.asset);
  const dir = `${root}/task-${n}`;
  await mkdir(dir);
  const report = () => {
    // nobody follows the progress here
  };
  await new Task(shop, job, { dir, signal: new AbortController().signal, report }).master();
  await admin.query("delete from app.media_jobs where id = $1", [s.job]); // the later tests claim their own
  return (await admin.query(LABEL, [s.drama])).rows;
}

test("VD-713.02 twenty files marked by three AI makers are labelled, twenty by cameras and editors are not", async () => {
  await clip(`${root}/plain.mp4`, { sound: null, seconds: 1 });
  for (const kind of ["jpg", "png"])
    await ffmpeg(`-i ${root}/plain.mp4 -frames:v 1 ${root}/plain.${kind}`);
  assert.deepEqual([BY_AI.length, BY_HAND.length], [20, 20]);
  const found = [];
  for (const [n, about] of [...BY_AI, ...BY_HAND].entries()) found.push(await readIn(about, n));
  const labelled = { ai_made: true, category: "unlabelled_ai", decision: "label_ai" };
  const none = { ai_made: false, category: null, decision: null, maker: null };
  assert.deepEqual(
    found.slice(0, 20),
    BY_AI.map(({ maker }) => [{ ...labelled, maker }]),
  );
  assert.deepEqual(
    found.slice(20),
    BY_HAND.map(() => [none]),
  );
});

/** Every start file of the episodes made below, and one saved copy of each. @type {{ file: string, episode: string }[]} */
const starts = [];
/** A film goes through the whole line; answers its episode, the folder of its package and the start files in there. @param {boolean} ai */
async function packed(ai) {
  const s = await put(`${root}/full.mp4`);
  if (ai) await admin.query("update app.dramas set ai_made = true where id = $1", [s.drama]);
  assert.equal(await next(), "ready");
  const folder = `${at}/p/${s.drama}/${String((await row(s)).package)}`;
  const inits = (await readdir(folder, { recursive: true })).filter((n) => n.endsWith("init.mp4"));
  assert.equal(inits.length, 5);
  return { episode: String(s.episode), folder, inits: inits.map((name) => `${folder}/${name}`) };
}
/** What a phone keeps of an episode: the start file and all pieces of one quality, here as one video. @param {string} folder @param {string} name */
async function download(folder, name) {
  const pieces = (await readdir(`${folder}/360`)).filter((n) => n.endsWith(".m4s")).sort();
  assert.notEqual(pieces.length, 0);
  const whole = ["init.mp4", ...pieces].map((n) => readFile(`${folder}/360/${n}`));
  return save(`${root}/${name}.mp4`, Buffer.concat(await Promise.all(whole)));
}

for (const part of [1, 2, 3, 4])
  test(`VD-713.10 five AI episodes in five qualities carry their own number in every start file, part ${part} of 4`, async () => {
    await clip(`${root}/full.mp4`, { seconds: 1, size: "1080x1920" });
    for (let n = 0; n < 5; n++) {
      const { episode, folder, inits } = await packed(true);
      for (const file of inits) {
        assert.ok((await readFile(file)).includes(`tribe:episode:${episode}`), file);
        starts.push({ file, episode });
      }
      starts.push({ file: await download(folder, episode), episode });
    }
  });

test("VD-713.10 a drama without AI has no tag in any quality", async () => {
  for (const file of (await packed(false)).inits)
    assert.equal((await readFile(file)).includes("tribe:"), false, file);
});

/** The operator's command, as staff run it. @param {string} file */
async function command(file) {
  const env = { ...process.env, DATABASE_URL: url };
  const said = await run(process.execPath, ["apps/worker/dist/src/ops.js", "whose", file], { env });
  return JSON.parse(said.stdout);
}

test("VD-713.04 120 files found elsewhere lead back to their episode; a file without our tag says none", async () => {
  assert.equal(starts.length, 120);
  let right = 0;
  for (const { file, episode } of starts) {
    const found = await whose(asWorker(pool, "ops"), file);
    if (found?.id === episode && found.number === 1 && found.title === "T") right += 1;
  }
  assert.equal(right, 120);
  const [one] = starts;
  const told = await command(String(one?.file));
  assert.deepEqual([told.kind, told.id, told.title], ["episode", one?.episode, "T"]);
  assert.match(told.drama, /^[0-9a-f-]{36}$/);
  assert.deepEqual(await command(`${root}/full.mp4`), { tag: "none" });
  // A viewer has no way to ask: it is an operator's command, and no address of the API takes a file or a tag.
  const { paths } = JSON.parse(await readFile("packages/contracts/openapi.json", "utf8"));
  assert.deepEqual(
    Object.keys(paths).filter((path) => /tag|whose|origin/u.test(path)),
    [],
  );
});
