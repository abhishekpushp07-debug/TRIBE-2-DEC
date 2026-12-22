// VD-121 to VD-123 inputs. Strict: an unknown member is a validation failure, so a client can never send an account id or a
// session id. Issues name the field, never the value.
import { z } from "zod";
/** The terms a new account accepts. An app that shows older ones is refused. */
export const TERMS_VERSION = "2026-12";
/** "98765 43210", "09876543210" and Hindi digits are one number: +919876543210. */
const oneForm = (typed: string): string => {
  const plain = typed.replace(/[\u0966-\u096F]/g, (digit) => String(digit.charCodeAt(0) - 0x0966)).replace(/[\s().-]/g, "");
  return "+91" + plain.replace(/^(?:\+91|0091|0|91(?=\d{10}$))/, "");
};
// +91 mobiles alone at launch (D-198): every SMS stays on the domestic route.
const phone = z.string().max(40).transform(oneForm).pipe(z.string().regex(/^\+91[6-9]\d{9}$/));
const device = z.string().regex(/^[A-Za-z0-9_-]{43}$/);  // 32 random bytes the app keeps on the phone
const digits = z.string().regex(/^\d{6}$/);
const challengeId = z.string().regex(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
// What the session list shows, for example "Redmi 12". PostgreSQL text cannot contain NUL.
const deviceName = z.string().trim().min(1).max(80).regex(/^[^\u0000-\u001F\uD800-\uDFFF]*$/u).optional();
const shared = z.boolean().optional();
const purpose = z.enum(["sign_in", "pin_reset", "new_number", "claim"]);  // claim (VD-709): it shows that a claimant can be reached and opens nothing
const birthDate = z.iso.date().refine((date) => date >= "1900-01-01");  // checked, then dropped: only the yes or no is kept
export const StartInput = z.object({ phone, device, purpose }).strict();
export const VerifyInput = z.object({ challengeId, code: digits, device }).strict();
export const SignUpInput = z.object({ challengeId, device, pin: digits, birthDate, termsVersion: z.literal(TERMS_VERSION), shared, deviceName }).strict();
export const SignInInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("bound"), phone, device, pin: digits, deviceName }).strict(),
  z.object({ kind: z.literal("code"), challengeId, device, pin: digits, shared, deviceName }).strict(),
]);
export const PinResetInput = z.object({ challengeId, device, newPin: digits }).strict();
/** `endOnly` is "not me": that one phone goes and the others stay. Without it every other phone goes. */
export const PinChangeInput = z.object({ currentPin: digits, newPin: digits, endOnly: challengeId.optional() }).strict();
export const NumberChangeInput = z.object({ currentPin: digits, challengeId }).strict();
export const RecoveryInput = z.object({ phone, device, reason: z.enum(["forgot_pin", "number_reissued", "lost_number"]) }).strict();
export const DraftProbeInput = z.object({ title: z.string().trim().min(1).max(120) }).strict();
