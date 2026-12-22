// VD-622: a price and a share to try out on the preview of earnings. Nothing of it is stored.
import { z } from "zod";

/** Whole rupees, as in a sell plan (VD-619.01). */
const price = z
  .string()
  .regex(/^\d{1,4}$/u)
  .transform(Number)
  .pipe(z.int().min(1).max(2000));
/** So many of a hundred people, with one decimal at most. */
const share = z
  .string()
  .regex(/^\d{1,3}(?:\.\d)?$/u)
  .transform(Number)
  .pipe(z.number().min(0.1).max(100));

export const EarningsQuery = z.strictObject({ price: price.optional(), share: share.optional() });
