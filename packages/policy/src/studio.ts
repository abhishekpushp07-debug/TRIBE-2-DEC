// Why a drama is not live (VD-601, VD-604), one list for the API, the pages and the phone. First what its creator can mend, in
// the order of the release check, each with the field that mends it; then what only we or the clock can end.
export const MENDS = {
  VIDEO_FORMAT: "episode.video",
  VIDEO_SOUND: "episode.video",
  VIDEO_LENGTH: "episode.video",
  VIDEO_REFUSED: "episode.video",
  CONVERSION_FAILED: "episode.retry",
  COVER_MISSING: "drama.cover",
  TITLE_REFUSED: "drama.title",
  LANGUAGE_NOT_OPEN: "drama.language",
  GENRE_MISSING: "drama.genres",
  RATING_MISSING: "drama.rating",
  RATING_REASON_MISSING: "drama.descriptors",
  AI_ANSWER_MISSING: "drama.ai_made",
  RIGHTS_MISSING: "drama.rights",
  UPLOAD_UNFINISHED: "episode.upload",
  FREE_FIVE_MISSING: "drama.episodes",
  RULES_NOT_ACCEPTED: "me.rules",
  MISSED_TIME: "drama.release_at",
  NOT_RELEASED: "drama.release",
  HIDDEN: "drama.show",
  REMOVED: "me.notices",
} as const;
export type Mend = keyof typeof MENDS;
export const WAITS = ["WAITING_FOR_CHECK", "CONVERTING", "HELD", "PAUSED", "SCHEDULED"] as const;
export type Wait = (typeof WAITS)[number];

/** Ruling 49: a language opens for release when its word list and a reader exist. */
export const OPEN_LANGUAGES: readonly string[] = ["hi", "en"];
