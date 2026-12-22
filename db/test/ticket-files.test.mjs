// VD-624.07: a file added to a question. The API, the strict store and a real media worker: what is taken, what is refused, and
// who gets an address.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { clip, run } from "../../apps/worker/dist/test/media/files.js";
import { mediaStand } from "./media-stand.ts";
import { rowsOf } from "./safety-kit.ts";
import { asker, photo, PLACE, sendTo, TRACES } from "./ticket-files-kit.ts";

const stand = await mediaStand("ticket_files");
const { db, api, call, store, root, told, close } = stand;
after(close);
const MB = 1024 * 1024;
/** @type {Buffer} */
let picture;
/** @type {Buffer} */
let film;
before(async () => {
  picture = await photo(root);
  // The place stands in the file as a whole, and in a mark of the picture's own track.
  const where = `-metadata location=+${PLACE}+077.2090/ -metadata comment=${PLACE} -metadata:s:v handler_name=at77.2090`;
  const out = `-c:v libx264 -preset ultrafast -b:v 300k -c:a aac ${where}`;
  film = await readFile(await clip(`${root}/film.mp4`, { seconds: 30, out }));
  assert.ok(picture.includes(PLACE) && film.includes(PLACE), "the place is in both files");
});
/** The names in the store below a question, once there are `count` of them or a few seconds have passed. @param {string} ticket @param {number} count */
async function names(ticket, count) {
  for (let n = 0; n < 50; n++) {
    if ((await store.list(`m/${ticket}`)).length === count) break;
    await pause(100);
  }
  return (await store.list(`m/${ticket}`)).map(({ key }) => key);
}

test("a picture and a clip of 30 s are taken; what is kept was drawn again, holds no place, and the sent files are gone", async () => {
  const { me, ticket, files, add, looked } = await asker(stand);
  /** @param {Buffer} body @param {string} type @param {string} kind */
  const kept = async (body, type, kind) => {
    const id = await add(body, type);
    assert.deepEqual(await looked(id), { id, kind, state: "ready", reason: null });
    const seen = await call(`GET ${files}/${id}`, null, me);
    assert.deepEqual([seen.status, seen.cache, seen.body.type], [200, "no-store", type]);
    const reply = await fetch(String(seen.body.url));
    assert.deepEqual([reply.status, reply.headers.get("content-type")], [200, type]);
    const bytes = Buffer.from(await reply.arrayBuffer());
    for (const word of TRACES) assert.equal(bytes.includes(word), false, `${type} holds ${word}`);
    return { id, bytes };
  };
  const [a, b] = [
    await kept(picture, "image/jpeg", "picture"),
    await kept(film, "video/mp4", "clip"),
  ];
  await writeFile(`${root}/kept.mp4`, b.bytes);
  const probe =
    "-v error -show_entries format=duration:format_tags:stream=codec_type -of default=nw=1";
  const { stdout } = await run("ffprobe", [...probe.split(" "), `${root}/kept.mp4`]);
  assert.match(stdout, /duration=(29\.9|30\.)/);
  assert.match(stdout, /codec_type=video\ncodec_type=audio/);
  assert.doesNotMatch(stdout, /location|comment/);
  // Exactly the two new files are left, under names that nobody was told.
  const left = await names(ticket, 2);
  assert.equal(left.length, 2);
  assert.ok(left.every((name) => !name.includes(a.id) && !name.includes(b.id)));
  assert.equal(told.text.includes("X-Amz") || told.text.includes(PLACE), false);
});

test("21 MB, another type and a wrong checksum are refused at the door, and no row is left", async () => {
  const { ticket, start } = await asker(stand);
  const big = await start(picture, "image/png", { bytes: 21 * MB });
  const { code, max_bytes: most } = big.body;
  assert.deepEqual([big.status, code, most], [413, "UPLOAD_TOO_LARGE", 20 * MB]);
  for (const type of ["application/vnd.android.package-archive", "text/html", "image/svg+xml"])
    assert.equal((await start(picture, type)).status, 400, type);
  assert.equal((await start(picture, "image/png", { checksum: "x" })).status, 400);
  const rows = await db.admin("select id from app.ticket_files where ticket_id = $1", [ticket]);
  assert.deepEqual(rows, []);
});

test("a program named as a picture or a clip and a broken picture are refused by name, and the store keeps nothing of them", async () => {
  const { me, ticket, files, add, looked } = await asker(stand);
  const program = (await readFile(process.execPath)).subarray(0, 64 * 1024);
  const windows = Buffer.concat([Buffer.from("MZ"), program]);
  const broken = Buffer.concat([picture.subarray(0, 40), Buffer.alloc(2000, 7)]);
  /** @param {Buffer} body @param {string} type @param {string} reason */
  const refused = async (body, type, reason) => {
    const id = await add(body, type);
    const { state, reason: why } = (await looked(id)) ?? {};
    assert.deepEqual([state, why], ["refused", reason]);
    assert.equal((await call(`GET ${files}/${id}`, null, me)).status, 404);
  };
  await refused(program, "image/png", "NOT_PICTURE");
  await refused(windows, "video/mp4", "NOT_VIDEO");
  await refused(broken, "image/jpeg", "DAMAGED");
  assert.deepEqual(await names(ticket, 0), []);
});

test("what was promised is what must arrive; five to a question; what never arrives leaves by itself a day later", async () => {
  const { me, ticket, files, start } = await asker(stand);
  const made = (await start(picture, "image/jpeg")).body;
  const finish = () => call(`POST ${files}/${String(made.id)}/finish`, {}, me);
  const early = await finish();
  assert.deepEqual([early.status, early.body.code], [409, "UPLOAD_INCOMPLETE"]);
  const other = Buffer.alloc(picture.length);
  assert.ok((await sendTo(made, other)) >= 400, "other bytes of the same length");
  assert.equal((await finish()).status, 409);
  const again = await start(picture, "image/jpeg");
  assert.equal(again.body.id, made.id, "the same file asked for again is the same row");
  for (let n = 1; n < 5; n++)
    assert.equal((await start(Buffer.from(`file ${n}`), "image/png")).status, 201);
  const sixth = await start(Buffer.from("one more"), "image/png");
  assert.deepEqual([sixth.status, sixth.body.code], [409, "LIST_LIMIT"]);
  const day =
    "update app.ticket_files set created_at = now() - interval '25 hours' where ticket_id = $1";
  await db.admin(day, [ticket]);
  const rows = () => db.admin("select id from app.ticket_files where ticket_id = $1", [ticket]);
  for (let n = 0; n < 100 && (await rows()).length > 0; n++) await pause(100);
  assert.deepEqual(await rows(), []);
});

test("an address goes to the creator alone, and works for a minute; a stranger gets 0 bytes", async () => {
  const { files, me, add, looked } = await asker(stand);
  const id = await add(picture, "image/jpeg");
  assert.equal((await looked(id))?.state, "ready");
  const other = await asker(stand);
  const strange = await call(`GET ${files}/${id}`, null, other.me);
  const { code, url } = strange.body;
  assert.deepEqual([strange.status, code, url], [404, "NOT_FOUND", undefined]);
  assert.equal((await call(`GET ${files}/${id}`)).status, 401);
  const own = await call(`GET ${other.files}/${id}`, null, other.me);
  assert.equal(own.status, 404, "through a question of their own");
  const wanted = { type: "image/png", bytes: 5, checksum: `${"A".repeat(43)}=` };
  assert.equal((await call(`POST ${files}`, wanted, other.me)).status, 404);
  assert.equal((await call(`POST ${files}/${id}/finish`, {}, other.me)).status, 404);
  assert.deepEqual(await db.as(other.me.id, "select id from app.ticket_files"), []);

  const address = new URL(String((await call(`GET ${files}/${id}`, null, me)).body.url));
  assert.equal(address.searchParams.get("X-Amz-Expires"), "60");
  assert.equal((await fetch(address)).status, 200);
  const longer = new URL(address);
  longer.searchParams.set("X-Amz-Expires", "604800");
  for (const door of [new URL(address.pathname, address.origin), longer]) {
    const reply = await fetch(door);
    assert.equal(reply.status, 403);
    assert.equal(Buffer.from(await reply.arrayBuffer()).includes("JFIF"), false);
  }
  assert.equal(api.logs.join("\n").includes("X-Amz"), false, "no address in a log");
});

test("of our staff only whoever has taken the ticket opens its files, and each look is one line of the log", async () => {
  const { me, ticket, add, looked } = await asker(stand);
  const id = await add(picture, "image/jpeg");
  assert.equal((await looked(id))?.state, "ready");
  const [a, b] = [await db.staff("support"), await db.staff("support")];
  const desk = `/staff/tickets/${ticket}`;
  const door = `GET ${desk}/files/${id}`;
  assert.equal((await call(`POST ${desk}/claim`, { version: 1 }, a)).status, 200);
  assert.equal((await call(door, null, b)).status, 403, "not on the ticket");
  assert.equal((await call(door, null, me)).status, 404, "the creator's own session");
  const seen = await call(door, null, a);
  assert.deepEqual([seen.status, seen.cache], [200, "no-store"]);
  assert.equal((await fetch(String(seen.body.url))).status, 200);
  const read = await call(`GET ${desk}`, null, a);
  assert.deepEqual(rowsOf(read.body.files), [{ id, kind: "picture" }]);
  const log =
    "select staff_id, act, refused from app.staff_log where case_id = $1 or subject = $1 order by at, id";
  assert.deepEqual(await db.admin(log, [ticket]), [
    { staff_id: a.id, act: "ticket.claim", refused: false },
    { staff_id: b.id, act: "staff.refused", refused: true },
    { staff_id: a.id, act: "ticket.file", refused: false },
    { staff_id: a.id, act: "ticket.read", refused: false },
  ]);
});
