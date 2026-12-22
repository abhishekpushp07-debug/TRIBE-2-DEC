// VD-602.01 (plan 08): which episode a file is, read from its name; what is not sure is marked and never guessed in silence.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import * as validators from "@tribe/validators";

/** @typedef {{ name: string, number: number | null, season: number | null, title: string, language: string | null }} Read */
const TABLE = new URL("episode-names.tsv", import.meta.url);

/** The names of one drop each, and what a person reads in them; "?": nobody can tell, so the mark is the right answer. */
async function drops() {
  const text = await readFile(TABLE, "utf8");
  return text
    .split(/^# .*\n/mu)
    .slice(1)
    .map((drop) => drop.trimEnd().split("\n").map(line));
}
/** @param {string} row @returns {Read} */
function line(row) {
  const [name = "", number, season, title = "", language] = row.split("\t");
  /** @param {string | undefined} text */
  const count = (text) => (/^\d/u.test(text ?? "") ? Number(text) : null);
  const read = { number: count(number), season: count(season), title: title.normalize("NFKC") };
  return { name, ...read, language: language ?? null };
}

test("VD-602.01 of 300 real style names at least 295 are read right, every other one is marked, none is wrong in silence", async () => {
  assert.equal(typeof validators.readNames, "function", "names can be read");
  const all = (await drops()).flatMap((drop) => {
    const read = validators.readNames(drop.map(({ name }) => name));
    return drop.map((wanted, i) => ({ wanted, read: read[i] }));
  });
  const readable = all.filter(({ wanted }) => wanted.number !== null);
  assert.ok(readable.length >= 300, String(readable.length));
  const right = readable.filter(({ wanted, read }) => {
    const { doubt, name, number, season, title, language } = read ?? {};
    const found = { name, number, season, title, language };
    return doubt === null && isDeepStrictEqual(found, wanted);
  });
  const others = all.filter((one) => !right.includes(one));
  const silent = others.filter(({ read }) => read?.doubt === null);
  assert.deepEqual(silent, [], "wrong and not marked");
  assert.ok(
    right.length >= readable.length - 5,
    JSON.stringify(
      others.filter(({ wanted }) => wanted.number !== null),
      null,
      1,
    ),
  );
});

test("VD-602.01 the drama's own name is no title, and covers and captions stand beside their film without a doubt", () => {
  const files = [
    "Rang - Ep 7.mp4",
    "Rang Ep 8 Rang - Milan.mp4",
    "ep7.jpg",
    "ep7.hi.srt",
    "ep7.srt",
  ];
  const read = validators.readNames(files, "Rang");
  assert.deepEqual(
    read.map(({ kind, number, title, language, doubt }) => [kind, number, title, language, doubt]),
    [
      ["video", 7, "", null, null],
      ["video", 8, "Milan", null, null],
      ["cover", 7, "", null, null],
      ["caption", 7, "", "hi", null],
      ["caption", 7, "", null, null],
    ],
  );
});

test("VD-602.01 names that somebody made to be slow are read as fast as any other", () => {
  const parts = [
    "ep 1 ",
    "ep1 2 3 ",
    "(",
    "- ",
    "final ",
    "ep",
    "2026-12-",
    "1 ",
    "..",
    "x5",
    "part ",
    "| ",
  ];
  const slow = parts
    .flatMap((part) => [part.repeat(255), `${part.repeat(255)}!`])
    .map((name) => name.slice(-255));
  const began = performance.now();
  const read = validators.readNames(
    Array.from({ length: 480 }, (_, i) => slow[i % slow.length] ?? ""),
  );
  assert.equal(read.length, 480);
  const took = performance.now() - began;
  assert.ok(took < 2000, `${took} ms`);
});
