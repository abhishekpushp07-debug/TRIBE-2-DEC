// VD-624.06 to .08: a creator's question to our staff, its lines, its files and the answer. Strict: no field names another person.
import { z } from "zod";

const id = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const said = {
  // PostgreSQL text cannot contain NUL. Unicode mode treats a valid surrogate pair as a single scalar.
  text: z
    .string()
    .trim()
    .min(3)
    .max(2000)
    .regex(/^[^\0\p{Cs}]*$/u),
  language: z.enum(["en", "hi"]),
};
export const TicketOpenInput = z.strictObject({
  kind: z.enum(["episode", "drama", "channel"]),
  id,
  /** The code of what stopped the creator, as the refusal, the hold or the upload named it. */
  reason: z
    .string()
    .regex(/^[A-Za-z][A-Za-z_]{1,40}$/)
    .default("OTHER"),
  ...said,
});
export const TicketLineInput = z.strictObject(said);

const version = z.int().min(1);
export const TicketClaimInput = z.strictObject({ version });
export const TicketAnswerInput = z.strictObject({ version, ...said });

export const TICKET_FILE_BYTES = 20 * 1024 * 1024;
const PICTURES = ["image/jpeg", "image/png", "image/webp"] as const;
const CLIPS = ["video/mp4", "video/quicktime", "video/webm"] as const;
export const TicketFileInput = z.strictObject({
  type: z.enum([...PICTURES, ...CLIPS]),
  bytes: z.int().min(1),
  /** SHA-256 of the file: exactly 32 bytes in canonical base64. */
  checksum: z.string().regex(/^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/),
});
