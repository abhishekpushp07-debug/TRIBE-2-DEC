// Inputs of the social lane (plan 07, phase 5). Strict: an unknown member is a validation failure.
import { z } from "zod";

/** The bell of a follow; leaving it out keeps the choice as it was. */
export const AlertChoice = z
  .object({ alerts: z.enum(["all", "some", "none"]).optional() })
  .strict();

const id = z.uuid().toLowerCase();
// PostgreSQL text cannot hold NUL, and a lone surrogate is not text.
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^\P{Cs}*$/u)
    .refine((value) => !value.includes("\0"));

const comment = line(1000);
/** The phone makes the id, so a resend is the same comment. */
export const CommentInput = z.object({ id, text: comment, parent_id: id.optional() }).strict();
export const CommentEdit = z.object({ text: comment }).strict();
export const CommentsOpen = z.object({ open: z.boolean() }).strict();
export const CommentsInput = z
  .object({ ids: z.array(id).min(1).max(50), show: z.boolean() })
  .strict();
export const WordsInput = z.object({ words: z.array(line(60)).max(1000) }).strict();

/** Where an item goes: behind another one, or on top with null. */
export const PlaceInput = z.object({ after: id.nullable() }).strict();
/** Adding to a playlist without a place puts the drama at the end. */
export const ItemInput = z.object({ after: id.nullable().optional() }).strict();
export const PlaylistInput = z
  .object({ title: line(100), visibility: z.enum(["public", "unlisted", "private"]) })
  .strict();

/** A phone's push address and its time zone, for example Asia/Kolkata; the database knows which zones exist. */
export const DeviceInput = z
  .object({
    token: z.string().regex(/^[\x21-\x7e]{16,4096}$/u),
    zone: z
      .string()
      .regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){1,2}$/u)
      .max(64),
  })
  .strict();
