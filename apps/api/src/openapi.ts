// The contract (P002 F, I): one operation per endpoint and method. packages/contracts generates the typed client from
// this document, and `contract check` compares the two.
import { NumberChangeInput, PinChangeInput, PinResetInput, RecoveryInput, SignInInput, SignUpInput, StartInput, VerifyInput } from "@tribe/validators";
import * as catalogue from "./drama/catalogue";
import * as feed from "./drama/feed";
import * as ops from "./drama/ops";
import * as playback from "./drama/playback";
import * as safety from "./drama/safety";
import * as social from "./drama/social";
import * as studio from "./drama/studio";
import * as uploads from "./drama/uploads";
import * as watch from "./drama/watch";
import { idempotencyHeader as idem } from "./inputs/api";
const ready = { type: "boolean", const: true };
const retry = { required: true, schema: { type: "integer", const: 5 } };
const Problem = { $ref: "#/components/schemas/Problem" };
const problemResponse = (description: string) => ({ description, content: { "application/problem+json": { schema: Problem } } });
export const OPERATIONS = [
  { method: "get", path: "/api/health", operationId: "getHealth", summary: "Readiness after a PostgreSQL round-trip",
    responses: { "200": { description: "Up", content: { "application/json": { schema: { type: "object", required: ["ok", "db"], additionalProperties: false, properties: { ok: ready, db: ready } } } } },
      "503": { ...problemResponse("DB_UNAVAILABLE or SHUTTING_DOWN"), headers: { "Retry-After": retry } },
      "429": problemResponse("RATE_LIMITED") } },
  { method: "get", path: "/api/health/machine", operationId: "getMachine", summary: "For the host: may this machine serve? Yes from its first good database check on, also while the database is away",
    responses: { "200": { description: "Keep it", content: { "application/json": { schema: { type: "object", required: ["ok"], additionalProperties: false, properties: { ok: ready } } } } },
      "503": { ...problemResponse("DB_UNAVAILABLE or SHUTTING_DOWN"), headers: { "Retry-After": retry } } } },
  ...authOperations(),
  ...catalogue.OPERATIONS, ...uploads.OPERATIONS, ...playback.OPERATIONS, ...watch.OPERATIONS,
  ...feed.OPERATIONS, ...social.OPERATIONS, ...safety.OPERATIONS, ...studio.OPERATIONS,
  ...ops.OPERATIONS,
] as const;
function authOperations() {
  const json = (schema: Record<string, unknown>) => ({ content: { "application/json": { schema } } });
  // The surrounding OpenAPI 3.1 document supplies the JSON Schema dialect.
  function request(input: { toJSONSchema: (options: { io: "input" }) => object }) {
    const schema: Record<string, unknown> = { ...input.toJSONSchema({ io: "input" }) };
    delete schema.$schema;
    return { required: true, ...json(schema) };
  }
  const obj = (props: Record<string, unknown>, required = Object.keys(props)) => ({ type: "object", required, additionalProperties: false, properties: props });
  const str = { type: "string" }, maybe = { type: ["string", "null"] };
  const appVersion = { name: "X-App-Version", in: "header", required: false, schema: str, description: "The version as the app names it, for the list of phones" };
  const session = [{ session: [] }];
  const int = { type: "integer" };
  const access = { accessToken: str, accessExpiresAt: str };
  const entered = obj({ sessionToken: str, accountId: str, expiresAt: str, ...access });
  const DRAFT = obj({ id: str, title: str, createdAt: str });
  return [
    { method: "post", path: "/api/v1/auth/start", operationId: "startSignIn", summary: "Send a one-time code to a number. The same answer for every number; a repeat within a minute sends nothing", requestBody: request(StartInput),
      responses: { "202": { description: "The challenge the code belongs to", ...json(obj({ challengeId: str, resendAfterS: int })) }, "400": problemResponse("VALIDATION_FAILED; its issue names the phone"), "429": problemResponse("RATE_LIMITED"), "503": problemResponse("SIGN_IN_UNAVAILABLE") } },
    { method: "post", path: "/api/v1/auth/verify", operationId: "verifyCode", summary: "Enter the code. It works once, on the phone that asked, for five minutes and five tries; a number has ten wrong ones a day", requestBody: request(VerifyInput),
      responses: { "200": { description: "Does the number have an account? new or existing", ...json(obj({ kind: { type: "string", enum: ["new", "existing"] } })) }, "400": problemResponse("CODE_WRONG with triesLeft, or VALIDATION_FAILED"), "410": problemResponse("CODE_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/auth/sign-up", operationId: "signUp", summary: "Make the account after a verified code. The birth date is checked and not kept; under 18 waits 24 hours", parameters: [appVersion], requestBody: request(SignUpInput),
      responses: { "201": { description: "Signed in on a new account", ...json(entered) }, "400": problemResponse("PIN_TOO_EASY with its reason, or VALIDATION_FAILED"), "403": problemResponse("NOT_ELIGIBLE with Retry-After"), "409": problemResponse("ACCOUNT_EXISTS"), "410": problemResponse("CODE_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/auth/sign-in", operationId: "signIn", summary: "Enter the PIN on a phone that is bound to the number, or right after its code", parameters: [appVersion], requestBody: request(SignInInput),
      responses: { "200": { description: "Signed in", ...json(entered) }, "400": problemResponse("VALIDATION_FAILED"), "401": problemResponse("PIN_WRONG with triesLeft, or CODE_NEEDED"), "410": problemResponse("CODE_EXPIRED"), "423": problemResponse("PIN_LOCKED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/auth/pin-reset", operationId: "resetPin", summary: "A new PIN after a code for pin_reset, on any phone. Every session ends; sign in with the same challenge and the new PIN", requestBody: request(PinResetInput),
      responses: { "204": { description: "The new PIN counts" }, "400": problemResponse("PIN_TOO_EASY with its reason, or VALIDATION_FAILED"), "403": problemResponse("PROOF_NEEDED: 90 days unused"), "410": problemResponse("CODE_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/auth/refresh", operationId: "refreshAccess", summary: "A new ten-minute access token. The bearer is the session token from sign-in, never an access token", parameters: [appVersion], security: session,
      responses: { "200": { description: "An access token", ...json(obj(access)) }, "401": problemResponse("SESSION_EXPIRED with the reason of an ended phone, or NOT_AUTHENTICATED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/me/sessions/revoke", operationId: "revokeSessions", summary: "Sign out every other device of the caller", parameters: [idem], security: session,
      responses: { "200": { description: "Revoked", ...json(obj({ revoked: { type: "integer" }, generation: { type: "integer" }, ...access })) },
        "401": problemResponse("SESSION_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "get", path: "/api/v1/me", operationId: "getMe", summary: "The signed-in account", security: session,
      responses: { "200": { description: "The account", ...json(obj({ accountId: str, generation: { type: "integer" }, shared: { type: "boolean" } })) },
        "401": problemResponse("SESSION_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/me/pin", operationId: "changePin", summary: "Change the PIN. This phone stays signed in; every other session ends, or with endOnly just that one (not me)", security: session, requestBody: request(PinChangeInput),
      responses: { "200": { description: "A fresh access token", ...json(obj({ generation: int, ...access })) }, "400": problemResponse("PIN_TOO_EASY with its reason, or VALIDATION_FAILED"), "401": problemResponse("PIN_WRONG with triesLeft, SESSION_EXPIRED or NOT_AUTHENTICATED"), "404": problemResponse("NOT_FOUND: endOnly is no session of this account"), "423": problemResponse("PIN_LOCKED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/me/number", operationId: "changeNumber", summary: "Change the number with the PIN and a code for new_number entered on the new one. Closed for 24 hours after a forgotten PIN", security: session, requestBody: request(NumberChangeInput),
      responses: { "204": { description: "The new number signs in; the old one is told" }, "400": problemResponse("VALIDATION_FAILED"), "401": problemResponse("PIN_WRONG with triesLeft, SESSION_EXPIRED or NOT_AUTHENTICATED"), "409": problemResponse("HELD_AFTER_RESET with opensAt"), "410": problemResponse("CODE_EXPIRED"), "423": problemResponse("PIN_LOCKED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "get", path: "/api/v1/me/sessions", operationId: "listSessions", summary: "The phones that are signed in to this account, newest first", security: session,
      responses: { "200": { description: "The sessions. newer: a phone that came after this one, to be told once. No token and no hash", ...json(obj({ items: { type: "array", items: obj({ id: str, device: maybe, appVersion: { ...maybe, description: "What its app said in x-app-version when it last signed in or refreshed" }, place: { ...maybe, description: "Its state or city then, never an address" }, shared: { type: "boolean" }, current: { type: "boolean" }, newer: { type: "boolean" }, createdAt: str, lastSeenOn: str }) } })) }, "401": problemResponse("SESSION_EXPIRED or NOT_AUTHENTICATED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "delete", path: "/api/v1/me/sessions/{id}", operationId: "endOneSession", summary: "Sign out one phone; it needs a code next time. Ending it again is the same 204", security: session,
      parameters: [{ name: "id", in: "path", required: true, schema: str }],
      responses: { "204": { description: "Ended" }, "401": problemResponse("SESSION_EXPIRED or NOT_AUTHENTICATED"), "404": problemResponse("NOT_FOUND"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/recovery-requests", operationId: "openRecoveryRequest", summary: "Ask for help with a lost number or PIN. The same answer for every number; asked again, the same phone hears where its request stands", requestBody: request(RecoveryInput),
      responses: { "202": { description: "Accepted", ...json(obj({ requestId: str, state: { type: "string", enum: ["open", "proof_needed", "approved", "rejected", "expired"] } })) }, "400": problemResponse("VALIDATION_FAILED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/me/session/end", operationId: "endSession", summary: "Sign out this device", parameters: [idem], security: session,
      responses: { "200": { description: "Ended", ...json(obj({ ended: { type: "boolean" } })) }, "401": problemResponse("SESSION_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "get", path: "/api/v1/me/draft-probes", operationId: "listDraftProbes", summary: "Declared deviation: account-owned probe rows standing in for B01 drafts", security: session,
      responses: { "200": { description: "Mine", ...json(obj({ items: { type: "array", items: DRAFT } })) }, "401": problemResponse("SESSION_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/me/draft-probes", operationId: "createDraftProbe", summary: "Create a probe row", parameters: [idem], security: session,
      requestBody: { required: true, ...json(obj({ title: str })) },
      responses: { "201": { description: "Created", ...json(DRAFT) }, "400": problemResponse("VALIDATION_FAILED"), "401": problemResponse("SESSION_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "get", path: "/api/v1/me/draft-probes/{id}", operationId: "getDraftProbe", summary: "One of my probe rows", security: session,
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      responses: { "200": { description: "Mine", ...json(DRAFT) }, "401": problemResponse("SESSION_EXPIRED"), "404": problemResponse("NOT_FOUND"), "429": problemResponse("RATE_LIMITED") } },
  ] as const;
}
export function buildOpenApi(): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const { method, path, ...op } of OPERATIONS) (paths[path] ??= {})[method] = op;
  return {
    openapi: "3.1.0", info: { title: "Tribe API", version: "0.2.0" }, servers: [{ url: "/" }], paths,
    components: { securitySchemes: { session: { type: "http", scheme: "bearer" } }, schemas: { Problem: { type: "object", required: ["type", "title", "status", "code", "correlationId"],
      properties: { type: { type: "string" }, title: { type: "string" }, status: { type: "integer" }, code: { type: "string" }, correlationId: { type: "string" },
        issues: { type: "array", items: { type: "object", required: ["path", "code"], properties: { path: { type: "string" }, code: { type: "string" } } } } } } } },
  };
}
