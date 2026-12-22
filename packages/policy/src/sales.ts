export interface SaleStep {
  readonly step: string;
  readonly name: string;
  readonly who: string;
  readonly state: "open" | "done";
}
/**
 * VD-619.09: what has to be done before anybody can pay real money, in this order. The list is the switch: sales stay closed
 * while one step is open. docs/ops/real-sales.md shows the same list and says how each step is done.
 */
export const SALE_STEPS = [
  { step: "payment_account", name: "Payment account", who: "Owner", state: "open" },
  { step: "legal_seller", name: "Legal seller", who: "Owner with a lawyer", state: "open" },
  { step: "tax_advice", name: "Tax advice", who: "Owner with a tax adviser", state: "open" },
  { step: "price_rules", name: "Price rules", who: "Owner", state: "open" },
  { step: "first_real_payment", name: "First real payment", who: "Owner", state: "open" },
] as const satisfies readonly SaleStep[];
export const salesOpen = (steps: readonly SaleStep[] = SALE_STEPS): boolean =>
  steps.every(({ state }) => state === "done");
