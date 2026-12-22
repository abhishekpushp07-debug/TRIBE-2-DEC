// TEST-DOUBLE(provider=payments, paid=yes): the supplier who takes the money, as our API meets it: signed messages, sent as often
// and in whatever order the test likes. The API under test runs with the stand-in on, in front of a local video edge.
import { createHmac } from "node:crypto";
import type { SeededAccount } from "@tribe/fixtures";
import { boot, uuid } from "./drama-lab.ts";
import { edgeEnv, openDouble } from "./edge-lab.ts";
import { type Answer, call, LIMITS } from "./sell-lab.ts";

export const PAY = { PAY_PROVIDER: "test", PAY_SECRET: "a-secret-of-the-tests-for-the-stand-in" };
const edge = await edgeEnv("bunny");
await openDouble(edge);
export const paying = await boot({ ...LIMITS, ...edge, ...PAY });

export const order = (drama: string, who: SeededAccount | null, at = paying): Promise<Answer> =>
  call(`POST /api/v1/dramas/${drama}/order`, { who, at, key: true });

/** One message about an order, as bytes: sent again it is the same message. */
export const message = (kind: string, ref: string, more: object = {}): string =>
  JSON.stringify({ merchant: "test", eventId: uuid(), kind, ref, ...more });
export async function say(
  text: string,
  { secret = PAY.PAY_SECRET, at = paying } = {},
): Promise<{ status: number; result: string }> {
  const answer = await fetch(`${at.url}/api/v1/payments/events`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-pay-signature": createHmac("sha256", secret).update(text).digest("hex"),
    },
    body: text,
  });
  const { result, code }: { result?: string; code?: string } = JSON.parse(await answer.text());
  return { status: answer.status, result: result ?? String(code) };
}
