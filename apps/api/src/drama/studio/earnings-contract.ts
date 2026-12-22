// The contract of the earnings pages (VD-622). Amounts of a preview are whole rupees, those of real sales are paise.
import { int, list, object, orNull, str, time } from "../catalogue/operation";
import { own } from "../feed/contract-own";
import type { Operation } from "../shared";

const day = { ...str, format: "date" };
const band = object({ from: int, to: int });
const number = { type: "number" };
const lines = object({ lines: int, paise: int });

const preview = own("get /api/v1/me/studio/dramas/{id}/earnings", {
  id: "getEarningsPreview",
  summary:
    "What a drama might earn: people who wanted its locked episodes, times a price, times a share. For the owner alone; nothing is stored",
  ok: object({
    label: {
      ...str,
      enum: ["preview_not_money_owed"],
      description: "These words stand beside every number of this answer, in the same size",
    },
    state: { ...str, enum: ["too_early", "price_missing", "range", "number"] },
    counted_to: time,
    people: { ...band, description: "Under 100 people a band, and their exact count nowhere" },
    price: orNull(object({ rupees: int, since: orNull(day) })),
    share: object({
      percent: number,
      source: { ...str, enum: ["own_assumption", "asked"] },
      since: orNull(day),
    }),
    before_fees_and_tax: { ...orNull(band), description: "Whole rupees, never rounded up" },
  }),
  refuses: ["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN"],
});
const query = (name: string, schema: object, description: string) => ({
  name,
  in: "query",
  required: false,
  schema,
  description,
});

export const EARNINGS: readonly Operation[] = [
  {
    ...preview,
    parameters: [
      ...(preview.parameters ?? []),
      query("price", int, "Rupees from 1 to 2,000, to try out in place of the plan's"),
      query("share", number, "How many of 100 would pay, with one decimal at most"),
    ],
  },
  own("get /api/v1/me/studio/channels/{id}/sales", {
    id: "getSales",
    summary: "The real sales of a channel by the supplier's report, for its owner alone",
    ok: object({
      state: { ...str, enum: ["not_open", "open"] },
      statement: orNull(
        object({
          sales: lines,
          refunds: lines,
          fees_paise: int,
          tax_paise: int,
          total_paise: int,
          payouts: list(object({ on: orNull(day), paise: int })),
          unmatched: list(
            object({
              line: int,
              why: { ...str, enum: ["unreadable", "unknown_drama", "twice"] },
            }),
          ),
        }),
      ),
    }),
    refuses: ["NOT_FOUND", "FORBIDDEN"],
  }),
];
