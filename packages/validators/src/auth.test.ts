// P007 D/O: the A02 inputs are strict; unknown members (a client-sent "adult" verdict) are refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as v from "./index";
const V = v as unknown as Record<string, unknown>;
test("auth inputs refuse unknown members and accept only S256", () => {
  const { AuthStartInput, AuthCallbackInput, RecoveryInput, DraftProbeInput } = V as Record<string, Parameters<typeof v.validate>[0]>;
  assert.ok(AuthStartInput && AuthCallbackInput && RecoveryInput && DraftProbeInput, "the A02 validators exist");
  const ch = "a".repeat(43);
  assert.equal(v.validate(AuthStartInput, { clientId: "tribe-mobile", returnRoute: "tribe://auth/callback", codeChallenge: ch, codeChallengeMethod: "S256" }).ok, true);
  assert.equal(v.validate(AuthStartInput, { clientId: "tribe-mobile", returnRoute: "tribe://auth/callback", codeChallenge: ch, codeChallengeMethod: "plain" }).ok, false);
  assert.equal(v.validate(AuthCallbackInput, { state: "s".repeat(43), code: "c".repeat(20), codeVerifier: "v".repeat(43) }).ok, true);
  assert.equal(v.validate(AuthCallbackInput, { state: "s".repeat(43), code: "c".repeat(20), codeVerifier: "v".repeat(43), adult: true }).ok, false);
  assert.equal(v.validate(RecoveryInput, { email: "tara@campus.test" }).ok, true);
  assert.equal(v.validate(RecoveryInput, { email: "not-an-email" }).ok, false);
  assert.equal(v.validate(DraftProbeInput, { title: "" }).ok, false);
});
