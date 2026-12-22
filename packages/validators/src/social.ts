// Inputs of the social lane (plan 07, phase 5). Strict: an unknown member is a validation failure.
import { z } from "zod";

/** The bell of a follow; leaving it out keeps the choice as it was. */
export const AlertChoice = z
  .object({ alerts: z.enum(["all", "some", "none"]).optional() })
  .strict();

const id = z.uuid().toLowerCase();
// PostgreSQL text cannot hold NUL, and a lone surrogate is not text.
const words = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^\P{Cs}*$/u)
    .refine((value) => !value.includes("\0"));
const line = (max: number) => words(max).min(1);

const comment = line(1000);
/** The phone makes the id, so a resend is the same comment. */
export const CommentInput = z.object({ id, text: comment, parent_id: id.optional() }).strict();
export const CommentEdit = z.object({ text: comment }).strict();
export const CommentsOpen = z.object({ open: z.boolean() }).strict();
/** When the creator's list was read, as the list said it. */
const readAt = z.iso.datetime().optional();
export const ReadAt = z.object({ read_at: readAt }).strict();
export const CommentsInput = z
  .object({ ids: z.array(id).min(1).max(50), show: z.boolean(), read_at: readAt })
  .strict();
export const WordsInput = z.object({ words: z.array(line(60)).max(1000) }).strict();
/** How strict the filter is on all dramas of a creator. */
export const LevelInput = z.object({ level: z.enum(["none", "basic", "strict", "all"]) }).strict();
/** A word of the platform's list. A "mild" one counts from Strict on, and a "fine" phrase is read past. */
export const StaffWordInput = z
  .object({
    word: line(60),
    category: z.enum(["abuse", "threat", "sexual", "spam", "child", "mild", "fine"]),
  })
  .strict();

/** Where an item goes: behind another one, or on top with null. */
export const PlaceInput = z.object({ after: id.nullable() }).strict();
export const ListQuery = z.object({ sort: z.enum(["own", "added", "watched"]).default("own") });
/** Which dramas leave my list in one call. */
export const ClearInput = z.object({ what: z.enum(["finished", "gone"]) }).strict();
export const PlaylistInput = z
  .object({
    title: line(100),
    description: words(1000).default(""),
    visibility: z.enum(["public", "unlisted", "private"]),
  })
  .strict();

/** The phone makes the link's id: ten signs without i, l, o and u. */
export const ShareInput = z
  .object({ target: id, link: z.string().regex(/^[0-9a-hjkmnp-tv-z]{10}$/u) })
  .strict();

const time = z.iso.datetime({ offset: true });
/** A poll has 2 to 4 choices and an end; a post without a time is out at once. */
export const PostInput = z
  .object({
    text: line(2000),
    drama_id: id.optional(),
    choices: z.array(line(65)).min(2).max(4).optional(),
    closes_at: time.optional(),
    publish_at: time.optional(),
  })
  .strict()
  .refine((post) => (post.choices === undefined) === (post.closes_at === undefined), {
    path: ["closes_at"],
  });
export const VoteInput = z.object({ choice: z.int().min(1).max(4) }).strict();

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
