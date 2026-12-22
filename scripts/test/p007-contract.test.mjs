// P007 D (REQ-16xx, Engineering p060): one OpenAPI 3.1 operation per A02 endpoint, with the exact refusal codes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
const ROOT = join(import.meta.dirname, "..", "..");
const doc = () => { try { return createRequire(import.meta.url)(join(ROOT, "apps/api/dist/src/openapi.js")).buildOpenApi(); } catch { return { paths: {} }; } };
const EXPECT = {
  "post /api/v1/auth/start": { id: "startSignIn", codes: { 400: "VALIDATION_FAILED", 429: "RATE_LIMITED", 503: "SIGN_IN_UNAVAILABLE" } },
  "post /api/v1/auth/verify": { id: "verifyCode", codes: { 400: "CODE_WRONG", 410: "CODE_EXPIRED" } },
  "post /api/v1/auth/sign-up": { id: "signUp", codes: { 400: "PIN_TOO_EASY", 403: "NOT_ELIGIBLE", 409: "ACCOUNT_EXISTS", 410: "CODE_EXPIRED" } },
  "post /api/v1/auth/sign-in": { id: "signIn", codes: { 401: "PIN_WRONG", 410: "CODE_EXPIRED", 423: "PIN_LOCKED", 429: "RATE_LIMITED" } },
  "post /api/v1/auth/pin-reset": { id: "resetPin", codes: { 400: "PIN_TOO_EASY", 410: "CODE_EXPIRED" } },
  "post /api/v1/me/pin": { id: "changePin", bearer: true, codes: { 401: "PIN_WRONG", 423: "PIN_LOCKED" } },
  "get /api/v1/me/sessions": { id: "listSessions", bearer: true, codes: { 401: "SESSION_EXPIRED" } },
  "delete /api/v1/me/sessions/{id}": { id: "endOneSession", bearer: true, codes: { 401: "SESSION_EXPIRED", 404: "NOT_FOUND" } },
  "post /api/v1/me/sessions/revoke": { id: "revokeSessions", idem: true, bearer: true, codes: { 401: "SESSION_EXPIRED", 429: "RATE_LIMITED" } },
  "post /api/v1/recovery-requests": { id: "openRecoveryRequest", codes: { 400: "VALIDATION_FAILED", 429: "RATE_LIMITED" } },
  "get /api/v1/me": { id: "getMe", bearer: true, codes: { 401: "SESSION_EXPIRED" } },
};
test("D the A02 endpoints are in the contract with their operation ids, Idempotency-Key, bearer auth and exact refusal codes", () => {
  const d = doc();
  for (const [k, e] of Object.entries(EXPECT)) {
    const [m, p] = k.split(" "); const op = d.paths[p]?.[m]; assert.ok(op, `${k} is in the contract`); assert.equal(op.operationId, e.id);
    if (e.idem) assert.ok((op.parameters ?? []).some((x) => x.name === "Idempotency-Key" && x.in === "header" && x.required), `${k} requires Idempotency-Key`);
    if (e.bearer) assert.deepEqual(op.security, [{ session: [] }], `${k} needs a session`);
    for (const [st, code] of Object.entries(e.codes)) assert.match(op.responses[st]?.description ?? "", new RegExp(`\\b${code}\\b`), `${k} ${st} ${code}`);
  }
  assert.equal(d.components?.securitySchemes?.session?.scheme, "bearer");
});
