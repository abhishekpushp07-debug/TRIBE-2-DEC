// VD-622: what a drama might earn: people who wanted its locked episodes, times a price, times a stated share of them who would
// pay. It is a preview and not money owed, and no code, answer or page calls it income.

/** Nobody has bought a drama here yet, so this share is our own guess, and the page says so. The first month of real sales (VD-622.08)
 * replaces it. */
export const SHARE = { percent: 5, source: "own_assumption", since: "2026-12-22" } as const;

const SURE = 100;
const EARLY = 50;
interface Band {
  readonly from: number;
  readonly to: number;
}
/** Under a hundred people a number would promise too much, so they are said as a band, and their exact count nowhere. */
function bandOf(people: number): Band {
  if (people < EARLY) return { from: 0, to: EARLY - 1 };
  return people < SURE ? { from: EARLY, to: SURE - 1 } : { from: people, to: people };
}

/** Whole rupees before fees and tax, never rounded up. The share is counted in thousandths, so that no fraction is lost. */
const rupees = (people: number, price: number, percent: number) =>
  Math.floor((people * price * Math.round(percent * 10)) / 1000);

interface Preview {
  readonly state: "too_early" | "price_missing" | "range" | "number";
  readonly people: Band;
  readonly before_fees_and_tax: Band | null;
}
export function previewOf(people: number, price: number | null, percent: number): Preview {
  const band = bandOf(people);
  if (people < EARLY) return { state: "too_early", people: band, before_fees_and_tax: null };
  if (price === null) return { state: "price_missing", people: band, before_fees_and_tax: null };
  return {
    state: people < SURE ? "range" : "number",
    people: band,
    before_fees_and_tax: {
      from: rupees(band.from, price, percent),
      to: rupees(band.to, price, percent),
    },
  };
}
