// A file that says it was made with AI labels its drama, whatever container the mark sits in.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { before, test } from "node:test";
import { clip, ffmpeg, scratch } from "../dist/test/media/files.js";

const dir = await scratch("marks");
before(() => {
  assert.ok(
    existsSync(new URL("../src/media/marks.ts", import.meta.url)),
    "the mark reader exists",
  );
});
const IPTC = "http://cv.iptc.org/newscodes/digitalsourcetype/";
const NONE = { c2pa: false, sources: [], ai: "none" };

/** @param {string} type @param {Buffer} body */
const box = (type, body) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
/** The parts of a C2PA store that matter here: the JUMBF label and the text of an action. @param {string} source */
const credentials = (source) =>
  box(
    "jumb",
    Buffer.concat([
      box("jumd", Buffer.from("c2pa\0")),
      Buffer.from(`cbor digitalSourceType ${IPTC}${source}`),
    ]),
  );
const C2PA = Buffer.from("d8fec3d61b0e483c92975828877ec481", "hex");

/** @param {string} name @param {Buffer} bytes */
async function read(name, bytes) {
  const { readMarks } = await import("../dist/src/media/marks.js");
  await writeFile(join(dir, name), bytes);
  return readMarks(join(dir, name));
}

test("content credentials and IPTC marks are found in video and pictures", async () => {
  const mp4 = await readFile(await clip(join(dir, "a.mp4"), { sound: null }));
  await ffmpeg(`-i ${join(dir, "a.mp4")} -frames:v 1 ${join(dir, "a.jpg")}`);
  const jpg = await readFile(join(dir, "a.jpg"));
  assert.deepEqual(await read("plain.mp4", mp4), NONE);
  assert.deepEqual(await read("plain.jpg", jpg), NONE);
  const made = Buffer.concat([
    mp4,
    box("uuid", Buffer.concat([C2PA, credentials("trainedAlgorithmicMedia")])),
  ]);
  assert.deepEqual(await read("made.mp4", made), {
    c2pa: true,
    sources: ["trainedAlgorithmicMedia"],
    ai: "yes",
  });
  const camera = Buffer.concat([
    mp4,
    box("uuid", Buffer.concat([C2PA, credentials("digitalCapture")])),
  ]);
  assert.deepEqual(await read("camera.mp4", camera), {
    c2pa: true,
    sources: ["digitalCapture"],
    ai: "none",
  });
  const xmp = Buffer.from(
    `http://ns.adobe.com/xap/1.0/\0<x Iptc4xmpExt:DigitalSourceType="${IPTC}compositeWithTrainedAlgorithmicMedia"/>`,
  );
  const app1 = Buffer.from([0xff, 0xe1, 0, 0]);
  app1.writeUInt16BE(xmp.length + 2, 2);
  const mixed = Buffer.concat([jpg.subarray(0, 2), app1, xmp, jpg.subarray(2)]);
  assert.deepEqual(await read("mixed.jpg", mixed), {
    c2pa: false,
    sources: ["compositeWithTrainedAlgorithmicMedia"],
    ai: "yes",
  });
});

test("the words inside the picture data of a video are not a mark", async () => {
  const mp4 = await readFile(await clip(join(dir, "b.mp4"), { sound: null }));
  const inside = Buffer.concat([mp4, box("mdat", Buffer.from(`${IPTC}trainedAlgorithmicMedia`))]);
  assert.deepEqual(await read("inside.mp4", inside), NONE);
});

test("a box that claims to be endless or empty ends the search", async () => {
  const lying = Buffer.concat([
    box("ftyp", Buffer.from("isom")),
    Buffer.from([0, 0, 0, 1]),
    Buffer.from("moov"),
    Buffer.alloc(8, 255),
  ]);
  assert.deepEqual(await read("lying.mp4", lying), { ...NONE, ai: "unknown" });
  assert.deepEqual(
    await read("tiny.mp4", Buffer.concat([box("ftyp", Buffer.from("isom")), Buffer.alloc(8)])),
    NONE,
  );
});

test("VD-208 a mark that is cut, huge or forged is unknown, never clean, and is read in no time", async () => {
  const mp4 = await readFile(await clip(join(dir, "c.mp4"), { sound: null }));
  const mark = box("uuid", Buffer.concat([C2PA, credentials("trainedAlgorithmicMedia")]));
  const broken = {
    "cut.mp4": Buffer.concat([mp4, mark.subarray(0, 40)]),
    "forged.mp4": Buffer.concat([mp4, box("uuid", Buffer.concat([C2PA, Buffer.alloc(900, 7)]))]),
    "huge.mp4": Buffer.concat([mp4, box("uuid", Buffer.concat([C2PA, Buffer.alloc(40 << 20)]))]),
  };
  const started = performance.now();
  for (const [name, bytes] of Object.entries(broken))
    assert.equal((await read(name, bytes)).ai, "unknown", name);
  assert.ok(performance.now() - started < 2000);
});
