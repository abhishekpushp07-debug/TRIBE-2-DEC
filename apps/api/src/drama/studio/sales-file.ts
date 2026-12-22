// VD-622.07: the report of a payment supplier, one line for each sale and refund, as the page of sales shows it. It counts in whole
// paise and writes nothing anywhere: a line that it cannot read or place is named and stays out of every sum.
const LINE =
  /^(?<id>[\w-]{1,64}),(?<kind>sale|refund),(?<drama>[\da-f-]{36}),(?<amount>\d{1,9}\.\d\d),(?<fee>\d{1,9}\.\d\d),(?<tax>\d{1,9}\.\d\d),(?<paid>\d{4}-\d\d-\d\d)?$/u;

type Why = "unreadable" | "unknown_drama" | "twice";
interface Money {
  readonly id: string;
  readonly kind: string;
  readonly drama: string;
  readonly amount: number;
  readonly fee: number;
  readonly tax: number;
  readonly paid: string;
}
interface Sum {
  readonly lines: number;
  readonly paise: number;
}
export interface Statement {
  readonly sales: Sum;
  readonly refunds: Sum;
  readonly fees_paise: number;
  readonly tax_paise: number;
  /** Sales less refunds, fees and tax. */
  readonly total_paise: number;
  /** What was paid out on each day; null: not yet. */
  readonly payouts: readonly { on: string | null; paise: number }[];
  /** By its place in the file, the line with the names of the columns being the first. */
  readonly unmatched: readonly { line: number; why: Why }[];
}

/** Stands behind every date in the order of the letters. */
const LATER = "later";
const paise = (rupees = "") => Number(rupees.replace(".", ""));
function read(text: string): Money | null {
  const parts = LINE.exec(text)?.groups;
  if (!parts) return null;
  const { id = "", kind = "", drama = "", amount, fee, tax, paid = LATER } = parts;
  return { id, kind, drama, amount: paise(amount), fee: paise(fee), tax: paise(tax), paid };
}
const total = (lines: readonly Money[], part: (line: Money) => number) =>
  lines.reduce((sum, line) => sum + part(line), 0);
const net = ({ kind, amount, fee, tax }: Money) => (kind === "sale" ? amount : -amount) - fee - tax;

/** The columns are id, kind, drama, amount, fee, tax and paid_out, in this order. */
export function statementOf(file: string, dramas: ReadonlySet<string>): Statement {
  const good = new Map<string, Money>();
  const unmatched: { line: number; why: Why }[] = [];
  const place = (text: string): Money | Why => {
    const money = read(text);
    if (!money) return "unreadable";
    if (!dramas.has(money.drama)) return "unknown_drama";
    return good.has(money.id) ? "twice" : money;
  };
  const [, ...lines] = file.trimEnd().split(/\r?\n/u);
  for (const [i, text] of lines.entries()) {
    const placed = place(text);
    if (typeof placed === "string") unmatched.push({ line: i + 2, why: placed });
    else good.set(placed.id, placed);
  }
  const all = [...good.values()];
  const sumOf = (kind: string): Sum => {
    const some = all.filter((line) => line.kind === kind);
    return { lines: some.length, paise: total(some, (line) => line.amount) };
  };
  const days = [...new Set(all.map((line) => line.paid))];
  return {
    sales: sumOf("sale"),
    refunds: sumOf("refund"),
    fees_paise: total(all, (line) => line.fee),
    tax_paise: total(all, (line) => line.tax),
    total_paise: total(all, net),
    payouts: days.toSorted().map((day) => ({
      on: day === LATER ? null : day,
      paise: total(
        all.filter((line) => line.paid === day),
        net,
      ),
    })),
    unmatched,
  };
}
