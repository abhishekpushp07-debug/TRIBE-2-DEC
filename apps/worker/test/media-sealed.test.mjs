// VD-212 and VD-221: what is stored is what was judged, a second program can prove it, and a phone learns nothing more.
import assert from "node:assert/strict";
import { appendFile, copyFile, cp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { clip, one, openShop, run, save, seed, standIn } from "../dist/test/media/shop.js";
import { decide, live } from "../dist/test/media/verdicts.js";

const { root, admin, pool, put, next, row, at } = await openShop("sealed", dbs);
const film = await clip(`${root}/film.mp4`, { seconds: 3, picture: "smptebars" });
/** One byte is another one. @param {string} file */
async function bend(file) {
  const bytes = await readFile(file);
  bytes[1000] = Number(bytes[1000]) ^ 1;
  await writeFile(file, bytes);
}

test("VD-212 a second program proves a copy of a package from its record; a changed byte, a file more, a missing strip and a swapped picture are named", async () => {
  const s = await put(film);
  assert.equal(await next(), "ready");
  const { package: id, files, digest } = await row(s);
  const lines = Object.entries(files ?? {}).map(([name, [, sha]]) => `${name}:${sha}`);
  await writeFile(`${root}/list`, `${lines.join("\n")}\n`);
  const checker = new URL("../../../scripts/drama/check-package.sh", import.meta.url).pathname;
  let copies = 0;
  /** @param {(copy: string) => Promise<unknown>} change */
  const check = async (change) => {
    const copy = `${root}/copy${copies++}`;
    await cp(`${at}/p/${s.drama}/${String(id)}`, copy, { recursive: true });
    await change(copy);
    return run(checker, [copy, `${root}/list`, String(digest)]);
  };
  const whole = await check(() => Promise.resolve());
  assert.equal(whole.stdout, `whole: ${lines.length} files\n`);
  await assert.rejects(
    check((copy) => bend(`${copy}/360/000.m4s`)),
    /360\/000\.m4s/,
  );
  await assert.rejects(
    check((copy) => appendFile(`${copy}/more.txt`, "x")),
    /more\.txt/,
  );
  await assert.rejects(
    check((copy) => rm(`${copy}/strip-01.jpg`)),
    /strip-01\.jpg/,
  );
  await assert.rejects(
    check((copy) => copyFile(`${copy}/strip-01.jpg`, `${copy}/poster-1.jpg`)),
    /poster-1\.jpg/,
  );
});

/** A stored playlist: the files it names and the length it tells in ms. @param {string} file */
async function told(file) {
  const text = await readFile(file, "utf8");
  const parts = [...text.matchAll(/#EXTINF:([\d.]+)/g)].map(([, seconds]) => Number(seconds));
  const names = [...(text.match(/^\d+\.m4s$|(?<=URI=")[^"]+/gm) ?? [])];
  return { names, ms: parts.reduce((sum, seconds) => sum + seconds * 1000, 0) };
}
/** One quality of a stored package against its public line. @param {string} folder @param {{ w: number, bytes: number }} line */
async function whole(folder, { w, bytes }) {
  const stored = await readdir(`${at}/${folder}/${w}`);
  const { names, ms } = await told(`${at}/${folder}/${w}/index.m3u8`);
  assert.deepEqual([...names, "index.m3u8"].sort(), stored.sort(), "listed files are stored files");
  const parts = names.filter((name) => name.endsWith(".m4s"));
  const files = await Promise.all(parts.map((name) => stat(`${at}/${folder}/${w}/${name}`)));
  const sum = files.reduce((all, { size }) => all + size, 0);
  assert.equal(bytes, sum, `the bytes of ${w}`);
  return ms;
}

test(
  "VD-212 twenty packages: the public list has the written fields and no other, no secret, right bytes; playlists name the stored files and tell the length within 50 ms",
  { timeout: 300_000 },
  async () => {
    const silent = await clip(`${root}/silent.mp4`, { seconds: 2, sound: null });
    const longer = await clip(`${root}/longer.mp4`, { seconds: 7.4 });
    for (let i = 0; i < 20; i++) {
      const s = await put([film, silent, longer][i % 3] ?? film);
      assert.equal(await next(), "ready");
      const { package: id, sha256 } = await row(s);
      const sql = "select manifest from app.media_assets where id = $1";
      const { manifest } = await one(admin, sql, [s.asset]);
      assert.equal(
        Object.keys(manifest).sort().join(" "),
        "captions duration_ms height loudness posters renditions silent skipped strip v width",
      );
      const open = JSON.stringify(manifest);
      for (const secret of [id, sha256, s.owner, s.key, s.asset])
        assert.ok(!open.includes(String(secret)));
      for (const line of manifest.renditions) {
        assert.equal(Object.keys(line).sort().join(" "), "bytes codecs h kbps w");
        const ms = await whole(`p/${s.drama}/${String(id)}`, line);
        const real = [3000, 2000, 7400][i % 3] ?? 0;
        assert.ok(Math.abs(ms - real) <= 50, `package ${i}: ${ms} ms of ${real}`);
        assert.ok(Math.abs(manifest.duration_ms - real) <= 50);
      }
    }
  },
);

test("VD-221 one changed byte makes another file: a person's pass on the first does not count for it, and the judge looks again", async () => {
  const person = (await seed(admin)).owner;
  await admin.query("delete from app.media_jobs");
  const refusing = { judge: standIn(() => 0.95) };
  const s = await put(film);
  assert.equal(await next("long", refusing), "review");
  assert.equal(await decide(pool, s, ["pass", person, String((await row(s)).sha256)]), "queued");
  assert.equal(await next("long", refusing), "ready", "the person's word counts for this file");
  const bytes = await readFile(film);
  bytes.write("K", bytes.indexOf("Lavf")); // the name of the program that wrote it
  const changed = await put(await save(`${root}/changed.mp4`, bytes), { beside: s });
  assert.equal(await next("long", refusing), "review");
  assert.equal((await row(changed)).reason, "SAFETY_BLOCKED");
  assert.deepEqual([await live(admin, s), await live(admin, changed)], [true, false]);
});
