// @tribe/policy (P002): the error-code catalogue shared by the API, the worker and the app. No business rules yet.
export const ERROR_CODES = {
  NOT_FOUND: { status: 404, title: "Not found" },
  VALIDATION_FAILED: { status: 400, title: "The request is not valid" },
  BODY_TOO_LARGE: { status: 413, title: "The request body is too large" },
  RATE_LIMITED: { status: 429, title: "Too many requests" },
  DB_UNAVAILABLE: { status: 503, title: "The database is unavailable" },
  SHUTTING_DOWN: { status: 503, title: "The server is restarting" },
  BAD_JSON: { status: 400, title: "The request body is not valid JSON" },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, title: "The request body must be application/json" },
  IDEMPOTENCY_KEY_REQUIRED: { status: 400, title: "This command needs an Idempotency-Key header" },
  IDEMPOTENCY_CONFLICT: { status: 409, title: "This Idempotency-Key was used with a different request" },
  SIGNATURE_INVALID: { status: 401, title: "The provider signature is not valid" },
  INTAKE_UNAVAILABLE: { status: 503, title: "The event could not be stored; retry later" },
  NOT_AUTHENTICATED: { status: 401, title: "Sign in again" },
  FORBIDDEN: { status: 403, title: "This is not allowed for this account" },
  CORS_REFUSED: { status: 403, title: "This origin is not allowed" },
  INTERNAL: { status: 500, title: "Something went wrong" },
  // P007 / A02 (Engineering p060)
  CLIENT_NOT_REGISTERED: { status: 400, title: "This app or return address is not registered" },
  STATE_CONSUMED: { status: 400, title: "This sign-in attempt was already used or has expired" },
  TOKEN_INVALID: { status: 401, title: "The sign-in could not be verified" },
  SESSION_EXPIRED: { status: 401, title: "This session has ended; sign in again" },
  NOT_ELIGIBLE: { status: 403, title: "This account cannot be created" },
  REQUEST_OPEN: { status: 409, title: "A request is already open" },
  ISSUER_UNAVAILABLE: { status: 503, title: "Sign-in is unavailable; try again shortly" },
  // Drama app (plan 07)
  PRECONDITION_REQUIRED: { status: 428, title: "Send the If-Match header from your last read" },
  REVISION_CHANGED: { status: 412, title: "Someone changed this first; reload and try again" },
  CHANNEL_EXISTS: { status: 409, title: "This account already has a channel" },
  CHANNEL_REQUIRED: { status: 409, title: "Make your channel first" },
  HANDLE_TAKEN: { status: 409, title: "This handle is taken" },
  DETAILS_MISSING: { status: 409, title: "Fill in the missing details first" },
  EPISODE_NUMBER_TAKEN: { status: 409, title: "This drama already has an episode with that number" },
  EPISODE_NUMBER_FROZEN: { status: 409, title: "A released episode keeps its number" },
  FREE_EPISODES_FIRST: { status: 409, title: "Release episodes 1 to 5 first" },
  VIDEO_NOT_READY: { status: 409, title: "The video is not ready" },
  MOVE_REFUSED: { status: 409, title: "This cannot be done in its present state" },
  REMOVED_BY_PLATFORM: { status: 403, title: "The platform removed this" },
  GONE: { status: 410, title: "This is no longer available" },
  CHANNEL_SUSPENDED: { status: 403, title: "This channel is suspended and cannot change anything" },
  DECLARATION_FINAL: { status: 403, title: "After release this cannot be taken back" },
  EPISODES_STAY_FREE: { status: 409, title: "An episode that was free once stays free" },
  EPISODE_LOCKED: { status: 403, title: "This episode is locked" },
  UPLOAD_LIMIT: { status: 429, title: "Too many uploads at once" },
  UPLOAD_INCOMPLETE: { status: 409, title: "Some parts of the file have not arrived" },
  UPLOAD_CLOSED: { status: 409, title: "This upload has ended; start again" },
  STORE_UNAVAILABLE: { status: 503, title: "Uploads are unavailable; try again shortly" },
  PLAYBACK_UNAVAILABLE: { status: 503, title: "Playback is unavailable; try again shortly" },
  PUSH_UNAVAILABLE: { status: 503, title: "Phone alerts are unavailable; your alerts list still works" },
  NAME_NEEDED: { status: 409, title: "Choose a public name first" },
  TEXT_REFUSED: { status: 409, title: "Please choose other words" },
  LIST_LIMIT: { status: 409, title: "This list is full" },
  TICKET_INVALID: { status: 401, title: "Get a new viewer ticket" },
} as const;
export type ErrorCode = keyof typeof ERROR_CODES;
export const problemType = (code: ErrorCode) => `https://tribe.invalid/problems/${code.toLowerCase().replace(/_/g, "-")}`;
export * from "./config";
export * from "./clock";
export * from "./limiter";
export * from "./guard";
export * from "./gone";
export * from "./words/api";
export * from "./seal/api";
export * from "./address";
