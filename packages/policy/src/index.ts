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
  CORS_REFUSED: { status: 403, title: "This origin is not allowed" },
  INTERNAL: { status: 500, title: "Something went wrong" },
} as const;
export type ErrorCode = keyof typeof ERROR_CODES;
export const problemType = (code: ErrorCode) => `https://tribe.invalid/problems/${code.toLowerCase().replace(/_/g, "-")}`;
export * from "./config";
