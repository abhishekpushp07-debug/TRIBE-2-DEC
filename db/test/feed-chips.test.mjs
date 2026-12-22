// VD-411.03 (plan 07): every chip of every language on a catalogue of 10,000 dramas.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { GENRES, LANGUAGES } from "@tribe/validators";
import { FeedApp } from "./feed-app.ts";
import { ask } from "./feed-member.ts";
import { fillCatalogue } from "./feed-scale.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_chips", startApi, buildFeed);
after(() => app.close());
await fillCatalogue(app.s, 10_000);
await app.build(0);

test("VD-411.03 with 10,000 dramas every chip of 14 languages and 14 genres shows only cards that match it", async () => {
  for (const language of LANGUAGES) {
    const { chips } = (await ask(app, `GET /api/v1/public/home?language=${language}`)).body;
    assert.deepEqual(chips.languages.toSorted(), LANGUAGES.toSorted());
    assert.deepEqual(chips.genres.toSorted(), GENRES.toSorted(), language);
    for (const genre of chips.genres) {
      const { dramas } = (await app.page(`language=${language}&genre=${genre}`)).body;
      assert.equal(dramas.length, 20, `${language} ${genre}`);
      for (const card of dramas)
        assert.ok(card.language === language && card.genres.includes(genre), card.id);
    }
  }
});
