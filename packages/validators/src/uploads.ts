// VD-202. What a creator may upload: a video in parts of 8 MiB, or one small picture, each part with its SHA-256.
import { z } from "zod";

const MIB = 1024 * 1024;
export const UPLOAD_PART_BYTES = 8 * MIB;
const VIDEO_BYTES = 4096 * MIB;
const COVER_BYTES = 10 * MIB;
const VIDEO = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska"] as const;
const PICTURE = ["image/jpeg", "image/png", "image/webp"] as const;

/** Exactly 32 bytes in canonical base64. */
const digest = z.string().regex(/^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/);

export const uploadParts = (bytes: number): number => Math.ceil(bytes / UPLOAD_PART_BYTES);

export const UploadStartInput = z
  .object({
    kind: z.enum(["episode", "trailer", "cover"]),
    episode_id: z.uuid().optional(),
    type: z.enum([...VIDEO, ...PICTURE]),
    bytes: z.number().int().min(1).max(VIDEO_BYTES),
    checksums: z.array(digest).min(1).max(uploadParts(VIDEO_BYTES)),
  })
  .strict()
  .superRefine((input, context) => {
    const cover = input.kind === "cover";
    const refuse = (path: string) => {
      context.addIssue({ code: "custom", path: [path], message: "refused" });
    };
    if ((input.kind === "episode") !== (input.episode_id !== undefined)) refuse("episode_id");
    if (PICTURE.some((type) => type === input.type) !== cover) refuse("type");
    if (cover && input.bytes >= COVER_BYTES) refuse("bytes");
    if (input.checksums.length !== (cover ? 1 : uploadParts(input.bytes))) refuse("checksums");
  });
export type UploadStartInput = z.infer<typeof UploadStartInput>;

/** Which parts the phone wants addresses for: at most 100 at a time, none twice. */
export const UploadPartsInput = z
  .object({ numbers: z.array(z.number().int().min(1)).min(1).max(100) })
  .strict()
  .refine(({ numbers }) => new Set(numbers).size === numbers.length, { path: ["numbers"] });
