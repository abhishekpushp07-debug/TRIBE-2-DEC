// What a creator may send (plan 07). Strict, like auth.ts. The lists and lengths repeat the database's own checks, so a
// form can name the wrong field before the row is refused.
import { z } from "zod";

// PostgreSQL text holds neither NUL nor half a surrogate pair; a one-line text holds no control character at all.
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}\p{Cs}]*$/u);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\0\p{Cs}]*$/u);
/** An edit names at least one member. */
const some = (value: object) => Object.keys(value).length > 0;

const channel = {
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{2,29}$/),
  name: line(60),
  bio: text(1000),
};
export const ChannelInput = z.strictObject({ ...channel, bio: channel.bio.optional() });
export const ChannelEdit = z.strictObject(channel).partial().refine(some);
