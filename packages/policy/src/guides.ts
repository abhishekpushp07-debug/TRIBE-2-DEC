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

const MENDS: Partial<Record<Guide, string>> = {
  "film-upright": "NOT_VERTICAL",
  sound: "TOO_QUIET",
  cover: "NOT_PICTURE",
  title: "DETAILS_MISSING",
  "episode-length": "TOO_LONG TOO_SHORT",
  "video-file":
    "NOT_VIDEO TWO_VIDEOS CODEC DAMAGED CONVERSION_FAILED TOO_LARGE TOO_SMALL VIDEO_NOT_READY",
  "upload-trouble":
    "UPLOAD_LIMIT UPLOAD_INCOMPLETE UPLOAD_CLOSED UPLOAD_EXPIRED UPLOAD_TOO_LARGE STORE_UNAVAILABLE",
  "release-day": "RELEASE_MISSED MOVE_REFUSED",
  "free-five": "FREE_EPISODES_FIRST EPISODES_STAY_FREE",
  "episode-order": "EPISODE_NUMBER_TAKEN EPISODE_NUMBER_FROZEN",
  "age-rating": "age_rating",
  "ai-label": "unlabelled_ai DECLARATION_FINAL",
  rights: "copyright copyright_return",
  "safety-check": "SAFETY_REVIEW SAFETY_BLOCKED SAFETY_REJECTED JUDGE_AWAY safety_review",
  people: "privacy intimate_image impersonation",
  rules: "nudity violence hate harassment spam court_order other RULES_NOT_ACCEPTED",
  strikes: "channel_end CHANNEL_PAUSED",
  appeals: "REMOVED_BY_PLATFORM",
  channel: "CHANNEL_REQUIRED CHANNEL_EXISTS CHANNEL_SUSPENDED HANDLE_TAKEN",
  team: "REVISION_CHANGED",
};
const BY_REASON: ReadonlyMap<string, Guide> = new Map(
  GUIDES.flatMap((guide) =>
    (MENDS[guide]?.split(" ") ?? []).map((reason) => [reason, guide] as const),
  ),
);
export const REASONS: readonly string[] = [...BY_REASON.keys()];
/** Undefined for a code that stops no creator, or that is newer than this list. */
export const guideOf = (reason: string): Guide | undefined => BY_REASON.get(reason);
