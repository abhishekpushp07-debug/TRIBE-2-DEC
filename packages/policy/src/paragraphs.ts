// VD-717.04: which paragraph of the community rules explains a code. A refusal, a hold, a reason on a file or the kind of a
// case each has its line; scripts/drama/rules-check.ts stops the build at a code without one. The texts are in docs/legal.

/** Where anybody reads the texts. `#` and a paragraph, or a code, leads to the place. */
export const RULES_PAGE = "/legal/rules.html";

const LINES: Readonly<Record<string, string>> = {
  who: "NOT_ELIGIBLE ACCOUNT_EXISTS CHANNEL_EXISTS CHANNEL_REQUIRED underage",
  sexual: "nudity intimate_image child_safety",
  violence: "violence",
  hate: "hate harassment",
  "private-details": "NUMBER privacy",
  "honest-name": "HANDLE_TAKEN NAME_NEEDED impersonation",
  "own-work": "DECLARATION_FINAL copyright copyright_return",
  "ai-label": "unlabelled_ai",
  "age-rating": "AGE_CHECK_REQUIRED age_rating",
  comments: "WORD OWNER_WORD LINK REPEAT BLOCKED CHILD TEXT_REFUSED LIST_LIMIT",
  spam: "RATE_LIMITED UPLOAD_LIMIT spam",
  "video-file": `NOT_VIDEO NOT_VERTICAL NOT_PICTURE TOO_LONG TOO_SHORT TOO_SMALL TOO_LARGE TOO_QUIET TWO_VIDEOS CODEC
    DAMAGED CONVERSION_FAILED UPLOAD_INCOMPLETE UPLOAD_CLOSED UPLOAD_EXPIRED UPLOAD_TOO_LARGE BODY_TOO_LARGE`,
  "safety-check": "SAFETY_BLOCKED SAFETY_REVIEW SAFETY_REJECTED JUDGE_AWAY safety_review",
  strikes: "REMOVED_BY_PLATFORM CHANNEL_SUSPENDED CHANNEL_PAUSED GONE channel_end",
  release: `VIDEO_NOT_READY RELEASE_MISSED FREE_EPISODES_FIRST EPISODES_STAY_FREE EPISODE_LOCKED EPISODE_NUMBER_TAKEN
    EPISODE_NUMBER_FROZEN DETAILS_MISSING MOVE_REFUSED`,
  "account-safety": `CODE_WRONG CODE_EXPIRED CODE_NEEDED PIN_WRONG PIN_LOCKED PIN_TOO_EASY HELD_AFTER_RESET PROOF_NEEDED
    NOT_AUTHENTICATED SESSION_EXPIRED FORBIDDEN SIGN_IN_UNAVAILABLE`,
  "new-editions": "RULES_NOT_ACCEPTED REVISION_CHANGED PRECONDITION_REQUIRED",
  law: "court_order",
  complaints: "REQUEST_OPEN INTAKE_UNAVAILABLE delete_account other",
  "not-your-fault": `INTERNAL DB_UNAVAILABLE SHUTTING_DOWN STORE_UNAVAILABLE PLAYBACK_UNAVAILABLE PUSH_UNAVAILABLE NOT_FOUND
    VALIDATION_FAILED BAD_JSON UNSUPPORTED_MEDIA_TYPE CORS_REFUSED IDEMPOTENCY_KEY_REQUIRED IDEMPOTENCY_CONFLICT
    SIGNATURE_INVALID TICKET_INVALID`,
};

/** The paragraph of each code. */
export const PARAGRAPHS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(LINES).flatMap(([paragraph, codes]) =>
    codes.split(/\s+/u).map((code) => [code, paragraph]),
  ),
);
/** The paragraphs of a text, which begin with "## Title {#name}". */
export const paragraphsOf = (text: string): string[] =>
  [...text.matchAll(/^## .+ \{#([a-z-]+)\}$/gmu)].map(([, name = ""]) => name);
/** The paragraphs some code leads to and this text has not. */
export function missingParagraphs(text: string): string[] {
  const there = new Set(paragraphsOf(text));
  return [...new Set(Object.values(PARAGRAPHS))].filter((name) => !there.has(name));
}
