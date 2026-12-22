// P007 / A02 inputs (Engineering p060). Strict: an unknown member is a validation failure, so a client can never send
// its own verdict, account id or session generation.
import { z } from "zod";
const b64url = (min: number, max: number) => z.string().min(min).max(max).regex(/^[A-Za-z0-9_-]+$/);
export const AuthStartInput = z.object({
  clientId: z.string().regex(/^[a-z][a-z0-9-]{2,63}$/),
  returnRoute: z.string().min(8).max(300),
  codeChallenge: b64url(43, 128),
  codeChallengeMethod: z.literal("S256"),
  loginHint: z.string().max(80).optional(),
}).strict();
export const AuthCallbackInput = z.object({ state: b64url(16, 128), code: b64url(8, 256), codeVerifier: b64url(43, 128), shared: z.boolean().optional() }).strict();
// PostgreSQL text cannot contain NUL. Unicode mode treats a valid surrogate pair as a single scalar.
const recoveryNote = z.string().max(500).regex(/^[^\u0000\uD800-\uDFFF]*$/u);
export const RecoveryInput = z.object({ email: z.string().max(320).email(), note: recoveryNote.optional() }).strict();
export const DraftProbeInput = z.object({ title: z.string().trim().min(1).max(120) }).strict();
export type AuthStartInput = z.infer<typeof AuthStartInput>;
export type AuthCallbackInput = z.infer<typeof AuthCallbackInput>;
