// VD-102.02: the numbers of the drama app that people argue about, each once. A rule of the database and the contract hold some
// of them too; db/test/drama-numbers.test.mjs compares the three and names the file that differs.
export const DRAMA = {
  /** The first episodes of every drama are free, always (D-237). A creator may give more. */
  freeEpisodes: 5,
  /** Counted over the whole drama, all seasons. */
  maxEpisodes: 500,
  /** A play is a view after this long: once per viewer, episode and day (ruling 4). */
  viewMs: 3_000,
  /** A copy on the phone plays this long without a word from the server (ruling 14). */
  offlineDays: 7,
  /** The five qualities, as the width of an upright 9:16 picture (ruling 1). */
  widths: [270, 360, 540, 720, 1080],
} as const;
