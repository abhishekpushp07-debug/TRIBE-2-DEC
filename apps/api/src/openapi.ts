// The contract (P002 F, I): one operation per endpoint and method. packages/contracts generates the typed client from
// this document, and `contract check` compares the two.
import { AuthCallbackInput, AuthStartInput, RecoveryInput } from "@tribe/validators";
import * as catalogue from "./drama/catalogue";
import * as feed from "./drama/feed";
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
  ...authOperations(),
  ...catalogue.OPERATIONS, ...uploads.OPERATIONS, ...playback.OPERATIONS, ...watch.OPERATIONS,
  ...feed.OPERATIONS, ...social.OPERATIONS, ...safety.OPERATIONS, ...studio.OPERATIONS,
] as const;
function authOperations() {
  const json = (schema: Record<string, unknown>) => ({ content: { "application/json": { schema } } });
  // The surrounding OpenAPI 3.1 document supplies the JSON Schema dialect.
  function request(input: typeof AuthStartInput | typeof AuthCallbackInput | typeof RecoveryInput) {
    const schema = input.toJSONSchema({ io: "input" });
    delete schema.$schema;
    return { required: true, ...json(schema) };
  }
  const obj = (props: Record<string, unknown>, required = Object.keys(props)) => ({ type: "object", required, additionalProperties: false, properties: props });
  const str = { type: "string" };
  const session = [{ session: [] }];
  const access = { accessToken: str, accessExpiresAt: str };
  const DRAFT = obj({ id: str, title: str, createdAt: str });
  const recovery = obj({ id: str, state: { type: "string", enum: ["open", "proof_needed", "approved", "rejected", "expired"] }, requestedAt: str, expiresAt: str });
  return [
    { method: "post", path: "/api/v1/auth/start", operationId: "startAuth", summary: "Begin a sign-in attempt (PKCE S256, one-time state and nonce)", parameters: [idem],
      requestBody: request(AuthStartInput),
      responses: { "200": { description: "The attempt", ...json(obj({ transactionId: str, authorizeUrl: str, state: str, expiresAt: str })) },
        "400": problemResponse("CLIENT_NOT_REGISTERED or VALIDATION_FAILED"), "429": problemResponse("RATE_LIMITED"), "503": problemResponse("ISSUER_UNAVAILABLE") } },
    { method: "post", path: "/api/v1/auth/callback", operationId: "authCallback", summary: "Finish a sign-in attempt; creates the account once per (issuer, subject)", parameters: [idem],
      requestBody: request(AuthCallbackInput),
      responses: { "200": { description: "A session", ...json(obj({ sessionToken: str, accountId: str, generation: { type: "integer" }, created: { type: "boolean" }, expiresAt: str, separateFromExisting: { type: "boolean" }, ...access })) },
        "400": problemResponse("STATE_CONSUMED or VALIDATION_FAILED"), "401": problemResponse("TOKEN_INVALID"), "403": problemResponse("NOT_ELIGIBLE"), "429": problemResponse("RATE_LIMITED"), "503": problemResponse("ISSUER_UNAVAILABLE") } },
    { method: "post", path: "/api/v1/auth/refresh", operationId: "refreshAccess", summary: "A new ten-minute access token. The bearer is the session token from sign-in, never an access token", security: session,
      responses: { "200": { description: "An access token", ...json(obj(access)) }, "401": problemResponse("SESSION_EXPIRED or NOT_AUTHENTICATED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/me/sessions/revoke", operationId: "revokeSessions", summary: "Sign out every other device of the caller", parameters: [idem], security: session,
      responses: { "200": { description: "Revoked", ...json(obj({ revoked: { type: "integer" }, generation: { type: "integer" }, ...access })) },
        "401": problemResponse("SESSION_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "get", path: "/api/v1/me", operationId: "getMe", summary: "The signed-in account", security: session,
      responses: { "200": { description: "The account", ...json(obj({ accountId: str, generation: { type: "integer" }, shared: { type: "boolean" } })) },
        "401": problemResponse("SESSION_EXPIRED"), "429": problemResponse("RATE_LIMITED") } },
    { method: "post", path: "/api/v1/recovery-requests", operationId: "openRecoveryRequest", summary: "Find my work: ask to recover an earlier account", parameters: [idem], security: session,
      requestBody: request(RecoveryInput),
      responses: { "202": { description: "Accepted, neutrally: the same answer whatever the email matches", ...json(recovery) }, "400": problemResponse("VALIDATION_FAILED"),
        "401": problemResponse("SESSION_EXPIRED"), "409": problemResponse("REQUEST_OPEN"), "429": problemResponse("RATE_LIMITED") } },
    { method: "get", path: "/api/v1/recovery-requests/{id}", operationId: "getRecoveryRequest", summary: "The status of a Find my work request", security: session,
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      responses: { "200": { description: "The request", ...json(recovery) }, "401": problemResponse("SESSION_EXPIRED"), "404": problemResponse("NOT_FOUND"), "429": problemResponse("RATE_LIMITED") } },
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
