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
} as const;
export type ErrorCode = keyof typeof ERROR_CODES;
export const problemType = (code: ErrorCode) => `https://tribe.invalid/problems/${code.toLowerCase().replace(/_/g, "-")}`;
export * from "./config";
export * from "./clock";
export * from "./limiter";
export * from "./guard";
