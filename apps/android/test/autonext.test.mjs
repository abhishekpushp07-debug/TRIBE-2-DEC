// VD-809, VD-305: what the wall, the next episode and the end page may say, and what a pass may never do, read from the source.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../app/src/main/", import.meta.url));

/** @param {string} path */
function read(path) {
  const file = join(main, path);
  assert.ok(existsSync(file), `${path} is missing`);
  return readFileSync(file, "utf8");
}

/** The texts of one language by their names. @param {string} folder @param {string} file */
function words(folder, file) {
  const xml = read(`res/${folder}/${file}.xml`);
  const found = [...xml.matchAll(/<(?:string|item)\b([^>]*)>([^<]*)<\/(?:string|item)>/gu)];
  return found.map(([, named = "", text = ""]) => ({ named, text }));
}

// The eight tricks that no lock page of ours uses (VD-118.11, VD-809.11), each in both languages.
const TRICKS = {
  "a price": /₹|\bRs\b|rupee|price|रुपये|रुपए|कीमत|दाम/iu,
  "something to buy": /\bbuy\b|\bpay\b|purchase|subscribe|ख़रीद|खरीद|भुगतान/iu,
  "a countdown": /\bcountdown\b|seconds left|minutes left|time is running|समय बचा|सेकंड बचे|मिनट बचे/iu,
  "a discount": /discount|% off|\boffer\b|\bdeal\b|छूट|ऑफ़र|ऑफर/iu,
  "a rush": /hurry|last chance|only today|limited|जल्दी|आख़िरी मौका|आखिरी मौका|सिर्फ़ आज|सिर्फ आज/iu,
  "a crowd": /people (?:bought|unlocked)|लोगों ने (?:खरीदा|ख़रीदा|खोला)/iu,
  "a choice made beforehand": /recommended|most popular|best value|सबसे लोकप्रिय/iu,
  "shame for saying no": /no thanks, i|i don.t want|मुझे नहीं चाहिए/iu,
};

for (const file of ["player_next", "player_wall", "player_end"]) {
  test(`VD-809.11 the words of ${file} stand in Hindi and English and hold none of the eight tricks`, () => {
    const [en, hi] = [words("values", file), words("values-hi", file)];
    assert.ok(en.length > 0, "no words");
    assert.deepEqual(
      hi.map(({ named }) => named),
      en.map(({ named }) => named),
    );
    for (const { named, text } of en) assert.match(text, /[A-Za-z]/u, named);
    for (const { named, text } of hi) assert.match(text, /\p{Script=Devanagari}/u, named);
    for (const [trick, said] of Object.entries(TRICKS))
      for (const { named, text } of [...en, ...hi])
        assert.doesNotMatch(text, said, `${named}: ${trick}`);
  });
}

const PASSES = ["play/Pass.kt", "play/Passes.kt"].map((file) => `kotlin/dev/tribe/app/${file}`);
test("VD-303.11 a pass lives in memory alone: its code writes no file, no setting, no table and no log line", () => {
  for (const path of PASSES)
    assert.doesNotMatch(
      read(path),
      /\bLog\.|println|SharedPreferences|SQLite|FileOutputStream|writeText|openFileOutput|Parcel/u,
      path,
    );
});
test("the rules of a pass draw nothing, and what is drawn asks no server", () => {
  for (const path of PASSES) assert.doesNotMatch(read(path), /import androidx\.compose/u, path);
  for (const file of ["Wall", "EndPage", "NextUp"])
    assert.doesNotMatch(read(`kotlin/dev/tribe/app/player/${file}.kt`), /HttpURL|java\.net/u, file);
});
