// What a search finds and how long the API takes for it, one at a time, on the catalogue of search-fill.ts (VD-413.04, .07,
// .10; VD-415.02, .03, .08; VD-417.05, .08).
//   node benchmarks/drama/search.ts <database> [searches in each group]
import { GENRES, LANGUAGES } from "../../packages/validators/dist/index.js";
import { times } from "../../db/test/feed-world.ts";
import type { Page } from "../../db/test/search-app.ts";
import { nonsense, slip } from "../../db/test/search-slips.ts";
import { inRoman, mixed, titleOf } from "../../db/test/search-titles.ts";
import { adminClient } from "../../db/testdb.mjs";
import { WORDS, titleText } from "./search-fill.ts";
import { running } from "./search-group.ts";

const [database = "", many = "1000"] = process.argv.slice(2);
const N = Number(many);
const { group, stop } = await running(database);

let size = 1_000_000;
const letters = (n: number) => Array.from(titleText(n)).length;
/** A drama by chance; every twentieth is rated UA16 and found only by who asks for it. */
const picked = (seed: number, least = 1): number => {
  const n = mixed(seed) % size;
  return letters(n) >= least && n % 20 !== 0 ? n : picked(seed + 1_000_003, least);
};
/** The wanted title, or one written the same, stands among the first `top`. */
const holds =
  (n: number, top: number) =>
  ({ body }: Page) =>
    body.dramas.slice(0, top).some((card) => card.title === titleText(n));

try {
  const admin = await adminClient(database);
  const { rows: counted } = await admin.query<{ dramas: number }>(
    "select count(*)::int as dramas from app.search_dramas",
  );
  const { rows: handles } = await admin.query<{ handle: string; id: string }>(
    "select handle, channel_id as id from app.handles order by md5(handle) limit $1",
    [N],
  );
  await admin.end();
  size = counted[0]?.dramas ?? 0;
  console.log(JSON.stringify({ dramas: size }));
  await group(
    "warm",
    times(50, (n) => ({ query: { q: titleText(picked(n + 5e6)) } })),
  );
  await group(
    "exact titles, half in each script, first",
    times(N, (n) => picked(n)).map((n) => ({ query: { q: titleText(n) }, right: holds(n, 1) })),
  );
  await group(
    "mixed: 1 in 10 a very common word, else a word, two words or the start of a title",
    times(N, (n) => {
      const words = inRoman(titleOf(picked(n + 1e6), WORDS)).split(" ");
      const kinds = [words[0], words.slice(0, 2).join(" "), words.toReversed().join(" ")];
      const q = n % 10 === 0 ? inRoman([n % 20]) : (kinds[n % 3] ?? "");
      return { query: { q }, right: ({ body }) => body.dramas.length > 0 };
    }),
  );
  await group(
    "handles, first",
    handles.map(({ handle, id }) => ({
      query: { q: `@${handle}` },
      right: ({ body }) => body.channels[0]?.id === id,
    })),
  );
  await group(
    "one slip, top 3",
    times(N, (n) => picked(n + 2e6, 5)).map((n) => ({
      query: { q: slip(titleText(n), n) },
      right: holds(n, 3),
    })),
  );
  await group(
    "two slips, top 5",
    times(N, (n) => picked(n + 3e6, 8)).map((n) => ({
      query: { q: slip(slip(titleText(n), n), n + 5000) },
      right: holds(n, 5),
    })),
  );
  await group(
    "nonsense, nothing",
    times(N, (n) => ({ query: { q: nonsense(n) }, right: ({ body }) => body.dramas.length === 0 })),
  );
  await group(
    "pairs of a language and a genre without a word",
    LANGUAGES.slice(1).flatMap((language) =>
      GENRES.map((genre) => ({ query: { language, genre } })),
    ),
  );
  await group(
    "all filters with a word",
    times(N, (n) => ({
      query: {
        q:
          n % 5 === 0
            ? inRoman([n % 20])
            : (inRoman(titleOf(picked(n + 4e6), WORDS)).split(" ")[0] ?? ""),
        language: "hi",
        genre: GENRES[n % 14] ?? "",
        complete: 1,
        length: ["short", "medium", "long"][n % 3] ?? "",
        sort: ["best", "newest", "watched"][n % 3] ?? "",
      },
    })),
  );
} finally {
  await stop();
}
