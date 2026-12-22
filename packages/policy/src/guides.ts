// VD-624.01 and VD-624.02: the names of the Studio's guides, and for each reason that stops a creator the one guide that mends it.
// A refusal opens help/<language>/<guide>.html#<reason>: that line, the fix, then stands first.
export const GUIDES = [
  "film-upright",
  "light",
  "sound",
  "cover",
  "title",
  "captions",
  "first-three-seconds",
  "episode-ending",
  "episode-length",
  "video-file",
  "upload-trouble",
  "release-day",
  "free-five",
  "episode-order",
  "age-rating",
  "ai-label",
  "rights",
  "safety-check",
  "people",
  "rules",
  "strikes",
  "appeals",
  "channel",
  "codes",
  "team",
] as const;
export type Guide = (typeof GUIDES)[number];

/** The codes of the API, of the looks at a file, of the check of words (0162), of the Studio's home (studio.ts) and of the notices (0035, 0036). */
const OPENED_BY: Partial<Record<Guide, string>> = {
  "film-upright": "NOT_VERTICAL",
  sound: "TOO_QUIET VIDEO_SOUND",
  cover: "NOT_PICTURE COVER_MISSING",
  title:
    "DETAILS_MISSING TITLE_REFUSED TEXT_REFUSED WORD LINK NUMBER UPI LANGUAGE PERSON GENRE_MISSING LANGUAGE_NOT_OPEN",
  "episode-length": "TOO_LONG TOO_SHORT VIDEO_LENGTH",
  "video-file":
    "NOT_VIDEO TWO_VIDEOS CODEC DAMAGED CONVERSION_FAILED TOO_LARGE TOO_SMALL VIDEO_FORMAT VIDEO_NOT_READY CONVERTING",
  "upload-trouble":
    "UPLOAD_LIMIT UPLOAD_INCOMPLETE UPLOAD_UNFINISHED UPLOAD_CLOSED UPLOAD_EXPIRED UPLOAD_TOO_LARGE STORE_UNAVAILABLE",
  "release-day": "RELEASE_MISSED MISSED_TIME MOVE_REFUSED NOT_RELEASED SCHEDULED HIDDEN",
  "free-five": "FREE_EPISODES_FIRST FREE_FIVE_MISSING EPISODES_STAY_FREE",
  "episode-order": "EPISODE_NUMBER_TAKEN EPISODE_NUMBER_FROZEN EPISODES_FULL SEASON_BACKWARDS",
  "age-rating": "age_rating RATING_MISSING RATING_REASON_MISSING",
  "ai-label": "unlabelled_ai AI_ANSWER_MISSING DECLARATION_FINAL",
  rights: "copyright copyright_return RIGHTS_MISSING",
  "safety-check":
    "SAFETY_REVIEW SAFETY_BLOCKED SAFETY_REJECTED JUDGE_AWAY safety_review WAITING_FOR_CHECK HELD VIDEO_REFUSED RELEASE_HELD",
  people: "privacy intimate_image impersonation",
  rules: "nudity violence hate harassment spam court_order other RULES_NOT_ACCEPTED",
  strikes: "channel_end CHANNEL_PAUSED PAUSED",
  appeals: "REMOVED_BY_PLATFORM REMOVED",
  channel: "CHANNEL_REQUIRED CHANNEL_EXISTS CHANNEL_SUSPENDED HANDLE_TAKEN",
  team: "REVISION_CHANGED",
};
const BY_REASON: ReadonlyMap<string, Guide> = new Map(
  GUIDES.flatMap((guide) =>
    (OPENED_BY[guide]?.split(" ") ?? []).map((reason) => [reason, guide] as const),
  ),
);
export const REASONS: readonly string[] = [...BY_REASON.keys()];
/** Undefined for a code that stops no creator, or that is newer than this list. */
export const guideOf = (reason: string): Guide | undefined => BY_REASON.get(reason);
