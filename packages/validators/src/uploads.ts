// VD-202 and VD-203. What a creator may upload: a video in parts of 8 MiB, or one picture. The checksum of a part is asked
// for only when its address is, so a phone reads each part once, just before it sends it.
import { z } from "zod";

const MIB = 1024 * 1024;
const VIDEO = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska"] as const;
const PICTURE = ["image/jpeg", "image/png", "image/webp"] as const;
const kind = z.enum(["episode", "trailer", "cover"]);
/** Why a new video takes the place of one that is out. The studio shows it; viewers never do. */
export const WHYS = ["picture", "sound", "cut", "mistake", "rights", "other"] as const;

export const UPLOAD_PART_BYTES = 8 * MIB;
export const uploadMax = (of: z.infer<typeof kind>): number =>
  of === "cover" ? 20 * MIB : 4096 * MIB;

const UploadFile = z
  .object({
    kind,
    episode_id: z.uuid().optional(),
    type: z.enum([...VIDEO, ...PICTURE]),
    bytes: z.number().int().min(1),
    why: z.enum(WHYS).optional(),
    /** One line that viewers read beside the new video. */
    note: z
      .string()
      .trim()
      .regex(/^[^\p{Cc}\p{Cs}]{1,200}$/u)
      .optional(),
  })
  .strict()
  .superRefine((file, context) => {
    const refuse = (path: string) => {
      context.addIssue({ code: "custom", path: [path], message: "refused" });
    };
    if ((file.kind === "episode") !== (file.episode_id !== undefined)) refuse("episode_id");
    if (file.kind !== "episode" && file.why !== undefined) refuse("why");
    if (file.kind !== "episode" && file.note !== undefined) refuse("note");
    if (PICTURE.some((type) => type === file.type) !== (file.kind === "cover")) refuse("type");
  });
export type UploadFile = z.infer<typeof UploadFile>;

/** Up to 100 files start in one call, all or none. */
export const UploadStartInput = z.object({ files: z.array(UploadFile).min(1).max(100) }).strict();

const UploadPart = z
  .object({
    number: z.number().int().min(1),
    /** SHA-256 of the part: exactly 32 bytes in canonical base64. */
    checksum: z.string().regex(/^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/),
  })
  .strict();
export type UploadPart = z.infer<typeof UploadPart>;

/** The parts a phone wants addresses for: at most 100 at a time, none twice. */
export const UploadPartsInput = z
  .object({ parts: z.array(UploadPart).min(1).max(100) })
  .strict()
  .refine(({ parts }) => new Set(parts.map((part) => part.number)).size === parts.length, {
    path: ["parts"],
  });
