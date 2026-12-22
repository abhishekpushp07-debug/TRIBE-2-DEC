// VD-208: every file gets one answer, the facts of a good one or the one reason of a bad one.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { inspect } from "../dist/src/media/inspect.js";
import { clip, ffmpeg, run, scratch } from "../dist/test/media/files.js";
import { nextCall } from "./media/trouble.mjs";

const dir = await scratch("inspect");
/** @param {string} name */
const at = (name) => join(dir, name);
const FAST = "-c:v libx264 -preset ultrafast";
const VP = "-deadline realtime -cpu-used 8";

/** @param {string} file */
async function look(file) {
  return inspect(file, dir).then(
    (v) => `${v.width}x${v.height} ${v.fps} ${v.audio === null ? "silent" : "sound"}`,
    (/** @type {unknown} */ e) => (e instanceof Error && "reason" in e ? e.reason : e),
  );
}
/** Runs four at a time, asks twice, and compares every answer at once. @param {[string, () => Promise<unknown>][]} files */
async function answers(files) {
  /** @type {[string, unknown][]} */
  const got = [];
  const queue = files.map(([want, make], i) => async () => {
    const file = String(await make());
    const [first, second] = [String(await look(file)), String(await look(file))];
    assert.equal(second, first, "the same answer on a second run");
    got.push([`${i + 1} ${want}`, `${i + 1} ${first}`]);
  });
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      for (let next = queue.shift(); next; next = queue.shift()) await next();
    }),
  );
  assert.deepEqual(got.map(([, answer]) => answer).sort(), got.map(([want]) => want).sort());
}
/** @param {string} name @param {string} from @param {string} args */
const copy = async (name, from, args) => {
  await ffmpeg(`${args.replace("IN", from)} ${at(name)}`);
  return at(name);
};

const wide = await clip(at("wide.mp4"), { size: "640x360" });
const plain = await clip(at("plain.mp4"));
await writeFile(at("s.srt"), "1\n00:00:00,000 --> 00:00:01,000\nHi\n");
/** @type {[string, () => Promise<unknown>][]} */
const GOOD = [
  ["360x640 30 sound", () => Promise.resolve(plain)],
  ["540x960 30 sound", () => clip(at("g2.mp4"), { size: "540x960" })],
  ["1080x1920 30 sound", () => clip(at("g3.mov"), { size: "1080x1920", seconds: 1 })],
  ["720x960 30 sound", () => clip(at("g4.mp4"), { size: "720x960" })],
  ["360x640 30 sound", () => copy("g5.mp4", wide, "-display_rotation 90 -i IN -c copy")],
  ["360x640 30 sound", () => copy("g6.mp4", wide, "-display_rotation 270 -i IN -c copy")],
  ["360x640 30 silent", () => clip(at("g7.mp4"), { sound: null })],
  ["360x640 30 sound", () => clip(at("g8.mp4"), { rate: "60" })],
  ["360x640 24 sound", () => clip(at("g9.mp4"), { rate: "24" })],
  ["360x640 25 sound", () => clip(at("g10.mp4"), { rate: "25" })],
  ["360x640 24 sound", () => clip(at("g11.mp4"), { rate: "24000/1001" })],
  ["360x640 25 sound", () => clip(at("g12.mp4"), { rate: "50" })],
  ["360x640 30 sound", () => clip(at("g13.mp4"), { rate: "15" })],
  [
    "360x640 30 sound",
    () =>
      clip(at("g14.mov"), {
        out: "-pix_fmt yuv420p10le -c:v libx265 -preset ultrafast -x265-params log-level=none -c:a alac",
      }),
  ],
  ["360x640 30 sound", () => clip(at("g15.webm"), { out: `-c:v libvpx-vp9 ${VP} -c:a libopus` })],
  [
    "360x640 30 sound",
    () => clip(at("g16.webm"), { seconds: 1, out: `-c:v libvpx ${VP} -c:a libvorbis` }),
  ],
  [
    "360x640 30 sound",
    () => copy("g17.mkv", plain, `-i IN -i ${at("s.srt")} -map 0 -map 1 -c copy -c:s srt`),
  ],
  [
    "360x640 30 sound",
    () => clip(at("g18.mov"), { out: "-c:v prores_ks -profile:v 0 -c:a pcm_s16le" }),
  ],
  [
    "360x640 30 sound",
    () => clip(at("g19.mp4"), { size: "480x640", out: `-vf setsar=3/4 ${FAST} -c:a aac` }),
  ],
  [
    "360x640 30 silent",
    () =>
      clip(at("g20.mp4"), {
        rate: "1",
        seconds: 1800,
        picture: "color",
        sound: null,
      }),
  ],
];

const good = await clip(at("b.mp4"), { out: `${FAST} -c:a aac -movflags +faststart` });
const late = await clip(at("late.mp4"));
/** @param {string} name @param {string | Buffer} bytes */
const made = async (name, bytes) => {
  await writeFile(at(name), bytes);
  return at(name);
};
const secret = await made("secret.txt", "not for you");
const jpg = await copy("art.jpg", good, "-i IN -frames:v 1");
/** One picture that lasts for days. */
const slow = async () => {
  const b = await readFile(good);
  b.writeUInt32BE(0xffffff, b.indexOf("stts") + 16);
  return made("slow.mp4", b);
};
/** @type {[string, () => Promise<unknown>][]} */
const BAD = [
  ["NOT_VIDEO", () => made("empty.mp4", "")],
  ["NOT_VIDEO", () => made("text.mp4", "just words")],
  ["NOT_VIDEO", () => made("list.mp4", `#EXTM3U\n#EXTINF:1,\nfile://${secret}\n`)],
  ["NOT_VIDEO", () => made("concat.mp4", `ffconcat version 1.0\nfile '${good}'\n`)],
  ["NOT_VIDEO", () => Promise.resolve(jpg)],
  ["NOT_VIDEO", () => copy("tone.mp3", good, "-i IN -vn")],
  ["NOT_VIDEO", () => copy("tone.m4a", good, "-i IN -vn -c copy")],
  [
    "NOT_VIDEO",
    () =>
      copy("art.m4a", good, `-i IN -i ${jpg} -map 0:a -map 1 -c copy -disposition:v attached_pic`),
  ],
  ["NOT_VERTICAL", () => clip(at("b9.mp4"), { size: "640x360" })],
  ["NOT_VERTICAL", () => clip(at("b10.mp4"), { size: "480x480" })],
  ["NOT_VERTICAL", () => copy("b11.mp4", good, "-display_rotation 90 -i IN -c copy")],
  ["NOT_VERTICAL", () => clip(at("b12.mp4"), { size: "480x600" })],
  ["NOT_VERTICAL", () => clip(at("b13.mp4"), { size: "360x800" })],
  ["TOO_SMALL", () => clip(at("b14.mp4"), { size: "240x426" })],
  ["TOO_SHORT", () => clip(at("b15.mp4"), { seconds: 0.5 })],
  [
    "TOO_LONG",
    () => clip(at("b16.mp4"), { rate: "1", seconds: 1802, picture: "color", sound: null }),
  ],
  [
    "TOO_LARGE",
    () => clip(at("b17.mp4"), { size: "4608x8192", rate: "1", picture: "color", sound: null }),
  ],
  ["CODEC", () => clip(at("b18.mov"), { out: "-c:v mjpeg -c:a aac" })],
  ["CODEC", () => clip(at("b19.mkv"), { out: `${FAST} -c:a wavpack` })],
  ["DAMAGED", async () => made("b20.mp4", (await readFile(late)).subarray(0, 50_000))],
  ["DAMAGED", async () => made("b21.mp4", (await readFile(good)).subarray(0, 50_000))],
  ["DAMAGED", slow],
  ["TWO_VIDEOS", () => copy("b23.mp4", good, `-i IN -i ${good} -map 0 -map 1:v -c copy`)],
];

test("VD-208 twenty good files: shape after rotation, frame rate to deliver, sound or silent", async () => {
  assert.equal(GOOD.length, 20);
  await answers(GOOD);
});

test("VD-208 twenty-three bad files: each gets the one right reason", async () => {
  assert.equal(BAD.length, 23);
  await answers(BAD);
});

test("VD-208 a trimmed video is as long as a player shows it, and keeps its rate", async () => {
  const long = await clip(at("long.mp4"), { seconds: 20, out: `${FAST} -g 60 -c:a aac` });
  const cuts = [
    [1.5, 4],
    [0.4, 4],
    [1.9, 15],
  ];
  for (const [cut = 0, keep = 0] of cuts) {
    const file = at(`cut-${cut}.mp4`);
    await ffmpeg(`-ss ${cut} -i ${long} -t ${keep} -c copy ${file}`);
    const { seconds, fps } = await inspect(file, dir);
    assert.ok(Math.abs(seconds - keep) < 0.15, `cut ${cut}, keep ${keep}: ${seconds} s`);
    assert.equal(fps, 30);
  }
});

test("VD-208 a codec we never read is refused by its name, before any decoder sees the file", async () => {
  const snow = await clip(at("snow.mkv"), { out: "-c:v snow -strict -2 -c:a aac" });
  const [answer, asked] = await Promise.all([look(snow), nextCall("ffprobe")]);
  assert.equal(answer, "CODEC");
  assert.ok(asked.includes("-nofind_stream_info"), asked.join(" "));
});

test("VD-208 a Matroska file whose picture begins after its sound is whole", async () => {
  const six = await clip(at("six.mp4"), { seconds: 6 });
  for (const late of [0, 0.4, 0.7, 1.6]) {
    const how = `-f lavfi -i sine -itsoffset ${late} -i IN -map 1:v -map 0:a -t 8 -c:v copy -c:a aac`;
    const { seconds } = await inspect(await copy(`late-${late}.mkv`, six, how), dir);
    assert.ok(Math.abs(seconds - 6) < 0.05, `${late} s late: ${seconds} s`);
  }
});

test("VD-208 9:16, 10:16 and 3:4 pass; 4:5, 1:1 and 16:9 are NOT_VERTICAL; 1920x1080 with a turn mark passes", async () => {
  const flat = await clip(at("flat.mp4"), { size: "1920x1080", seconds: 1 });
  /** @param {string} size */
  const sized = (size) => () => clip(at(`s${size}.mp4`), { size, seconds: 1 });
  await answers([
    ["360x640 30 sound", sized("360x640")],
    ["400x640 30 sound", sized("400x640")],
    ["480x640 30 sound", sized("480x640")],
    ["NOT_VERTICAL", sized("480x600")],
    ["NOT_VERTICAL", sized("480x480")],
    ["NOT_VERTICAL", sized("640x360")],
    ["1080x1920 30 sound", () => copy("turned.mp4", flat, "-display_rotation 90 -i IN -c copy")],
  ]);
});

/** A film of so many seconds, one picture in each. @param {number} seconds */
const still = (seconds) =>
  clip(at(`still-${seconds}.mp4`), { rate: "1", seconds, picture: "color", sound: null });
/** The same film with a header that promises 90 s for the whole, the track and its pictures. @param {string} file */
async function lying(file) {
  const bytes = await readFile(file);
  /** @type {[string, number][]} */
  const lengths = [
    ["mvhd", bytes.readUInt32BE(bytes.indexOf("mvhd") + 16)],
    ["tkhd", bytes.readUInt32BE(bytes.indexOf("mvhd") + 16)],
    ["mdhd", bytes.readUInt32BE(bytes.indexOf("mdhd") + 16)],
  ];
  for (const [name, second] of lengths)
    bytes.writeUInt32BE(90 * second, bytes.indexOf(name) + (name === "tkhd" ? 24 : 20));
  return made("lying.mp4", bytes);
}
test("VD-208 the length comes from the pictures: 31 minutes under a header of 90 s, half an hour, one second more, under one second", async () => {
  const told = await run("ffprobe", [
    ..."-v error -show_entries format=duration -of csv=p=0".split(" "),
    await lying(await still(1860)),
  ]);
  assert.equal(Math.round(Number(told.stdout)), 90, "what the header says");
  await answers([
    ["TOO_LONG", () => Promise.resolve(at("lying.mp4"))],
    ["360x640 30 silent", () => still(1800)],
    ["TOO_LONG", () => still(1801)],
    ["TOO_SHORT", () => clip(at("blink.mp4"), { seconds: 0.9, sound: null })],
  ]);
});

test("VD-209 a playlist, a joining script or a call description that names other files is no video, and nothing opens it", async () => {
  let calls = 0;
  const server = createServer((_, res) => {
    calls++;
    res.end("x");
  });
  await new Promise((ok) =>
    server.listen(0, "127.0.0.1", () => {
      ok(null);
    }),
  );
  const address = server.address();
  const web = `http://127.0.0.1:${String(typeof address === "object" ? address?.port : 0)}`;
  const lists = {
    hls: `#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\n/etc/hostname\n#EXTINF:1,\n${web}/a.ts\n#EXT-X-ENDLIST\n`,
    concat: `ffconcat version 1.0\nfile /etc/hostname\nfile ${web}/b.mp4\n`,
    sdp: `v=0\no=- 0 0 IN IP4 127.0.0.1\ns=x\nc=IN IP4 127.0.0.1\nt=0 0\nm=video 5004 RTP/AVP 96\na=rtpmap:96 H264/90000\na=control:${web}/c\n`,
  };
  for (const [kind, text] of Object.entries(lists)) {
    const file = await made(`${kind}.mp4`, text);
    // Without a folder to work in no tool can start: the answer comes from the first bytes alone.
    await assert.rejects(inspect(file, at("nowhere")), { reason: "NOT_VIDEO" }, kind);
    assert.equal(await look(file), "NOT_VIDEO", kind);
  }
  assert.equal(calls, 0);
  server.close();
});
