// VD-215: a creator's own cover. One upright 9:16 picture in four widths, without a trace of where it was taken.
import assert from "node:assert/strict";
import { mkdir, readFile, stat, truncate } from "node:fs/promises";
import { test } from "node:test";
import { constants, crc32, deflateRawSync } from "node:zlib";
import * as dbs from "../../../db/testdb.mjs";
import { checkCover, writeCovers } from "../dist/src/media/cover.js";
import { facts } from "../dist/test/media/probe.js";
import { clip, ffmpeg, one, openShop, save, standIn } from "../dist/test/media/shop.js";

const { root, admin, put, next, row, stored } = await openShop("cover", dbs);
let folders = 0;
/** @param {string} file @param {(rgb: Uint8Array) => number} [score] */
async function cover(file, score) {
  const dir = `${root}/job${folders++}`;
  await mkdir(dir);
  const { verdict, size } = await checkCover(standIn(score), file, { dir, least: 640 });
  return { dir, verdict, size, names: await writeCovers({ dir }) };
}
/** @param {string} file */
const reason = (file) =>
  cover(file).then(
    () => "taken",
    (/** @type {unknown} */ e) => (e instanceof Error && "reason" in e ? e.reason : String(e)),
  );
/** @param {string} name @param {string} size @param {string} [out] */
const picture = async (name, size, out = "") => {
  await ffmpeg(
    `-f lavfi -i testsrc2=size=${size} -frames:v 1 ${out} ${root}/${name}`.replace("  ", " "),
  );
  return `${root}/${name}`;
};
/** A header block and its checksum. @param {string} type @param {Buffer} body */
const chunk = (type, body) => {
  const name = Buffer.concat([Buffer.from(type), body]);
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(body.length);
  sum.writeUInt32BE(crc32(name));
  return Buffer.concat([length, name, sum]);
};

test("VD-215 four widths, 9:16, small enough for a feed, nothing left of the camera", async () => {
  for (const file of [
    await picture("wide.jpg", "2400x1600"),
    await picture("tall.png", "900x2400"),
    await picture("plain.webp", "1080x1920"),
  ]) {
    const jpg = file.endsWith(".jpg") ? await readFile(file) : null;
    const place = Buffer.from("\xff\xe1\0\x1aExif\0\0GPS 28.6139 77.209", "latin1");
    if (jpg) await save(file, Buffer.concat([jpg.subarray(0, 2), place, jpg.subarray(2)]));
    const { dir, names, size } = await cover(file);
    assert.deepEqual(names, ["270.jpg", "360.jpg", "720.jpg", "1080.jpg"]);
    assert.deepEqual(size, { w: 1080, h: 1920 });
    for (const [name, h] of /** @type {const} */ ([
      ["270.jpg", 480],
      ["360.jpg", 640],
      ["720.jpg", 1280],
      ["1080.jpg", 1920],
    ])) {
      const about = await facts(`${dir}/${name}`, "v:0");
      assert.ok(
        about.includes(`width=${name.replace(".jpg", "")}`) && about.includes(`height=${h}`),
        name,
      );
      assert.ok(!(await readFile(`${dir}/${name}`)).includes("28.6139"), "no place");
    }
    const sizes = await Promise.all(names.map(async (n) => (await stat(`${dir}/${n}`)).size));
    const most = [25_000, 25_000, 60_000, 120_000];
    assert.ok(
      sizes.every((size, i) => size < Number(most[i])),
      String(sizes),
    );
  }
});

const SIZES = ["270x480", "360x640", "720x1280", "1080x1920"];
const CAMERA = Buffer.from("\xff\xe1\0\0Exif\0\0Make Redmi GPS 28.6139 77.2090 IMG_7", "latin1");
CAMERA.writeUInt16BE(CAMERA.length - 2, 2);
/** One photo of a phone through the four widths; answers with the number of right files. @param {number} i */
async function photo(i) {
  const jpg = await readFile(await picture(`p${i}.jpg`, `${640 + 40 * i}x${1300 + 20 * i}`));
  const bytes = Buffer.concat([jpg.subarray(0, 2), CAMERA, jpg.subarray(2)]);
  const { dir, names } = await cover(await save(`${root}/camera${i}.jpg`, bytes));
  for (const [n, name] of names.entries()) {
    const about = await facts(`${dir}/${name}`, "v:0");
    const [w = "", h = ""] = (SIZES[n] ?? "").split("x");
    assert.ok(about.includes(`width=${w}`) && about.includes(`height=${h}`), `${i} ${name}`);
    const made = await readFile(`${dir}/${name}`, "latin1");
    assert.ok(!/Exif|Redmi|28\.6139|IMG_7/.test(made), `${i} ${name}`);
  }
  return names.length;
}
test(
  "VD-215 twenty photos with place and maker data: 80 files of the right size and nothing of the camera in them",
  { timeout: 300_000 },
  async () => {
    let files = 0;
    for (let i = 0; i < 20; i += 5) {
      const five = await Promise.all([0, 1, 2, 3, 4].map((k) => photo(i + k)));
      files += five.reduce((sum, n) => sum + n, 0);
    }
    assert.equal(files, 80);
  },
);

test("VD-215 a photo that lies on its side stands upright", async () => {
  const jpg = await readFile(
    await picture("side.jpg", "1920x1080", "-vf drawbox=0:0:200:1080:magenta:fill"),
  );
  const turn = Buffer.from(
    "ffe1002245786966000049492a0008000000010012010300010000000600000000000000",
    "hex",
  );
  const file = await save(
    `${root}/turned.jpg`,
    Buffer.concat([jpg.subarray(0, 2), turn, jpg.subarray(2)]),
  );
  const { dir } = await cover(file);
  await ffmpeg(
    `-i ${dir}/270.jpg -vf crop=150:30:60:6,scale=1:1,format=rgb24 -f rawvideo ${dir}/dot`,
  );
  const [r = 0, g = 255, b = 0] = await readFile(`${dir}/dot`);
  assert.ok(r > 170 && g < 90 && b > 170, `the left edge is on top now: ${r} ${g} ${b}`);
});

test("VD-223 the judge sees the whole picture and the part that will be shown", async () => {
  const file = await picture("both.png", "1920x1080", "-vf drawbox=0:0:300:1080:magenta:fill");
  /** @type {boolean[]} */
  const seen = [];
  const { verdict } = await cover(file, (rgb) => {
    const magenta = Number(rgb[0]) > 200 && Number(rgb[1]) < 60;
    seen.push(magenta);
    return magenta ? 0.95 : 0;
  });
  assert.deepEqual(
    seen,
    [true, false],
    "outside the crop, but the picture is refused all the same",
  );
  assert.equal(verdict.verdict, "block");
});

/** A megabyte that promises a picture of 60,000 by 60,000 and unpacks to a gigabyte. @param {Buffer} png */
const bomb = (png) => {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(60_000, 0);
  head.writeUInt32BE(60_000, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const zeros = deflateRawSync(Buffer.alloc(2 ** 24), { finishFlush: constants.Z_FULL_FLUSH });
  const body = Buffer.concat([
    Buffer.from([0x78, 0x9c]),
    ...Array.from({ length: 64 }, () => zeros),
  ]);
  const parts = [chunk("IHDR", head), chunk("IDAT", body), chunk("IEND", Buffer.alloc(0))];
  return Buffer.concat([png.subarray(0, 8), ...parts]);
};

test("VD-215 a megabyte that unpacks to 60,000 by 60,000 and a picture cut in the middle: refused in under 5 s, the worker goes on and the old cover stays", async () => {
  const picked = await picture("live.png", "1080x1920");
  const good = await put(picked, { kind: "cover" });
  assert.equal(await next("quick"), "ready");
  const shown = await stored(`c/${good.drama}`);
  const sql = "select cover_id from app.dramas where id = $1";
  const png = await readFile(picked);
  const large = bomb(png);
  assert.ok(large.length > 900_000 && large.length < 1_100_000, `${large.length} bytes`);
  for (const [name, bytes] of Object.entries({ large, cut: png.subarray(0, png.length / 2) })) {
    const file = await save(`${root}/${name}.png`, bytes);
    const bad = await put(file, { kind: "cover", beside: good });
    const from = performance.now();
    assert.equal(await next("quick"), "refused", name);
    assert.ok(performance.now() - from < 5000, `${name}: ${performance.now() - from} ms`);
    const { state, reason } = await row(bad);
    const { cover_id: cover } = await one(admin, sql, [good.drama]);
    assert.deepEqual([state, reason, cover], ["rejected", "DAMAGED", good.asset]);
    assert.deepEqual(await stored(`c/${good.drama}`), shown);
  }
  const newer = await put(picked, { kind: "cover", beside: good });
  assert.equal(await next("quick"), "ready", "the worker goes on");
  assert.equal((await one(admin, sql, [good.drama])).cover_id, newer.asset);
});

test("VD-215 anything else gets one plain reason, fast", async () => {
  const good = await readFile(await picture("ok.png", "640x1136"));
  assert.equal(await reason(await save(`${root}/ok2.png`, good)), "taken");
  const heavy = await save(`${root}/heavy.png`, good);
  await truncate(heavy, 20 * 1024 * 1024);
  assert.equal(await reason(heavy), "taken", "20 MB to the byte");
  await truncate(heavy, 20 * 1024 * 1024 + 1);
  const started = performance.now();
  const answers = [
    await reason(await picture("a.gif", "640x1136")),
    await reason(await save(`${root}/b.jpg`, "<html><script>alert(1)</script>")),
    await reason(await save(`${root}/c.svg`, '<svg xmlns="http://www.w3.org/2000/svg"/>')),
    await reason(await clip(`${root}/d.mp4`, { seconds: 1 })),
    await reason(await picture("e.png", "639x1136")),
    await reason(await save(`${root}/f.png`, bomb(good))),
    await reason(heavy),
    await reason(await picture("g.png", "12100x640")),
    await reason(await save(`${root}/h.png`, good.subarray(0, 2000))),
    await reason(await save(`${root}/i.jpg`, "")),
  ];
  assert.deepEqual(answers, [
    "NOT_PICTURE",
    "NOT_PICTURE",
    "NOT_PICTURE",
    "NOT_PICTURE",
    "TOO_SMALL",
    "DAMAGED",
    "TOO_LARGE",
    "TOO_LARGE",
    "DAMAGED",
    "NOT_PICTURE",
  ]);
  assert.ok(performance.now() - started < 20_000);
});
