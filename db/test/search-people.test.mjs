// VD-414.13 (plan 07): what real people typed. Each miss is one line of tests/drama/words-people.json, and this test stays red
// until the search finds it. The script turns a sheet of typed words into a score and the lines to add.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { after, test } from "node:test";
import { openSearch } from "./search-app.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_people");
after(() => app.close());
/** @type {[string, string][]} */
const PEOPLE = JSON.parse(
  readFileSync(new URL("../../tests/drama/words-people.json", import.meta.url), "utf8"),
);

test("VD-414.13 every miss of a real person that was written down is found now", async () => {
  const ids = await release(
    app.s,
    PEOPLE.map(([title]) => ({ title })),
  );
  assert.deepEqual(
    await app.near(
      PEOPLE.map(([, typed]) => typed),
      ids,
      3,
    ),
    [],
  );
});

test("VD-414.13 a sheet of typed words gives a score and one line for each miss", async (t) => {
  await release(app.s, [{ title: "मेरी वाइफ का बदला" }, { title: "Zanjeer" }]);
  const sheet = new URL("../../tests/drama/words-sheet.tsv", import.meta.url).pathname;
  const script = new URL("../../scripts/drama/word-test.ts", import.meta.url).pathname;
  // This process carries the API's line to its database, so it must not stand still meanwhile.
  const running = spawn(process.execPath, [script, sheet, app.url]);
  const [[status], out] = await Promise.all([once(running, "close"), text(running.stdout)]);
  t.diagnostic(out.trim());
  assert.deepEqual(out.trim().split("\n"), [
    '["Zanjeer","kuch aur"]',
    "2 of 3 found in the top 3: 67%",
  ]);
  assert.equal(status, 1, "below 90 of 100");
});
