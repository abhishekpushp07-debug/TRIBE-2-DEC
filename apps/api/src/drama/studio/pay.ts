// VD-619.08: who takes the money for an order. Today that is a stand-in: it moves none, and it only runs where nobody outside this
// machine can reach it. Its messages go through the provider inbox, as those of a real supplier will.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Config } from "@tribe/policy";
import { db, withoutActor } from "../../db";
import { log } from "../../log";
import { receive, recover } from "../../receipts/api";

type Endpoint = Parameters<typeof receive>[1];
type Event = Parameters<Endpoint["project"]>[1];
type Reply = ReturnType<typeof receive>;
type Recovery = () => ReturnType<typeof recover>;

const signedBy = (secret: string) => (bytes: Uint8Array, signature: string) => {
  const want = createHmac("sha256", secret).update(bytes).digest("hex");
  return (
    want.length === signature.length && timingSafeEqual(Buffer.from(want), Buffer.from(signature))
  );
};
async function project(c: PoolClient, event: Event): Promise<void> {
  const { rows } = await c.query<{ gave: boolean }>(
    "select app.apply_payment($1, $2, $3) as gave",
    [event.channel, event.merchant, event.eventId],
  );
  if (rows[0]?.gave !== true) log("payment_without_order", {});
}

const state: { endpoint: Endpoint | null } = { endpoint: null };
/** Null: nobody takes payments here. */
export const till = (): Endpoint | null => state.endpoint;
/** Called once at boot, before the server listens. A wrong setting throws by its name. */
export function openPayments(
  { PAY_PROVIDER, PAY_SECRET }: Pick<Config, "PAY_PROVIDER" | "PAY_SECRET">,
  loopback: boolean,
): void {
  if (PAY_PROVIDER === "") return;
  if (PAY_PROVIDER !== "test" || !loopback) throw new Error("Invalid PAY_PROVIDER");
  if (PAY_SECRET.length < 32) throw new Error("Invalid PAY_SECRET");
  const authenticate = signedBy(PAY_SECRET);
  const source = { channel: "payment", merchant: PAY_PROVIDER, authenticate };
  state.endpoint = { source: { ...source, decode: (body) => body }, project };
}

export const take = (endpoint: Endpoint, wire: Parameters<typeof receive>[2]): Reply =>
  receive({ pool: db(), withoutActor }, endpoint, wire);
/** Messages that were kept but could not be applied at once are tried again by the process's own timer. */
export const payRecoveries = (pool: Pool): Recovery[] => {
  const endpoint = till();
  return endpoint === null ? [] : [() => recover({ pool, withoutActor }, endpoint)];
};
