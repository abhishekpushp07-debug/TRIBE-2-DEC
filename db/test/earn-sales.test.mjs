// VD-622.07, VD-622.08: the page of real sales. A made-up supplier's file gives it to the paisa; until someone can buy it says so.
import assert from "node:assert/strict";
import { test } from "node:test";
import { admin, built, rowOf, uuid } from "./drama-lab.ts";
import { creator, dice, get, released } from "./compare-lab.ts";

const { statementOf } = await built("apps/api/dist/src/drama/studio/sales-file.js");
const HEAD = "id,kind,drama,amount,fee,tax,paid_out";
const [mine, other, foreign] = [uuid(), uuid(), uuid()];
/** Whole paise as the supplier writes them: "49.00". @param {number} paise */
const money = (paise) => `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;
/** @typedef {{ id: string, kind: string, drama: string, amount: number, fee: number, tax: number, paid: string }} Sale */
/** @param {Sale} s */
const line = ({ id, kind, drama, amount, fee, tax, paid }) =>
  [id, kind, drama, money(amount), money(fee), money(tax), paid].join(",");

const roll = dice(622);
/** @type {Sale[]} */
const sales = Array.from({ length: 1000 }, (_, i) => {
  const amount = 100 + Math.floor(roll() * 200_000);
  const fee = Math.floor(amount * 0.0236);
  return {
    id: `pay_${String(i + 1)}`,
    kind: i % 20 === 7 ? "refund" : "sale",
    drama: i % 3 === 0 ? other : mine,
    amount,
    fee,
    tax: Math.floor(fee * 0.18),
    paid: ["2026-12-05", "2026-12-12", "2026-12-19", ""][Math.floor(i / 250)] ?? "",
  };
});
const lines = sales.map(line);
// Three lines are broken: an amount no program can read, a drama that is not this channel's, and one line that stands there twice.
lines[99] = (lines[99] ?? "").replace(/\.\d\d,/u, ";00,");
lines[499] = (lines[499] ?? "").replace(/[0-9a-f-]{36}/u, foreign);
lines[899] = lines[898] ?? "";
const good = sales.filter((_, i) => ![99, 499, 899].includes(i));
/** @param {(s: Sale) => number} read @param {(s: Sale) => boolean} [which] */
const sum = (read, which = () => true) => {
  let all = 0;
  for (const s of good) if (which(s)) all += read(s);
  return all;
};
/** What a line leaves over. @param {Sale} s */
const net = (s) => (s.kind === "sale" ? s.amount : -s.amount) - s.fee - s.tax;

test("VD-622.07 a made-up file of 1,000 lines with 50 refunds and 3 broken ones: every sum to the paisa, and the 3 lines named", () => {
  assert.equal(sales.filter((s) => s.kind === "refund").length, 50);
  const isSale = (/** @type {Sale} */ s) => s.kind === "sale";
  const statement = statementOf(`${[HEAD, ...lines].join("\r\n")}\r\n`, new Set([mine, other]));
  assert.deepEqual(statement, {
    sales: { lines: good.filter(isSale).length, paise: sum((s) => s.amount, isSale) },
    refunds: {
      lines: 50,
      paise: sum(
        (s) => s.amount,
        (s) => !isSale(s),
      ),
    },
    fees_paise: sum((s) => s.fee),
    tax_paise: sum((s) => s.tax),
    total_paise: sum(net),
    payouts: ["2026-12-05", "2026-12-12", "2026-12-19", null].map((on) => ({
      on,
      paise: sum(net, (s) => s.paid === (on ?? "")),
    })),
    unmatched: [
      { line: 101, why: "unreadable" },
      { line: 501, why: "unknown_drama" },
      { line: 901, why: "twice" },
    ],
  });
});

test("VD-622.07 half a paisa, a negative amount, a missing column and an unknown kind are named and never counted", () => {
  const sale = [mine, "49.00", "1.00", "0.18", "2026-12-05"];
  const wrong = [
    ["a", "sale", mine, "49.005", "1.00", "0.18", "2026-12-05"],
    ["b", "sale", mine, "-49.00", "1.00", "0.18", "2026-12-05"],
    ["c", "sale", mine, "49.00", "1.00", "0.18"],
    ["d", "gift", ...sale],
    ["e", "sale", mine, "4.9e1", "1.00", "0.18", "2026-12-05"],
    ["f", "sale", mine, "49.00", "1.00", "0.18", "5 Dec"],
  ];
  const text = [HEAD, ["g", "sale", ...sale].join(","), ...wrong.map((w) => w.join(","))];
  const { sales: sold, total_paise, unmatched } = statementOf(text.join("\n"), new Set([mine]));
  assert.deepEqual([sold, total_paise], [{ lines: 1, paise: 4900 }, 4782]);
  assert.deepEqual(
    unmatched,
    wrong.map((_, i) => ({ line: i + 3, why: "unreadable" })),
  );
  const none = statementOf(HEAD, new Set([mine]));
  assert.deepEqual([none.total_paise, none.payouts, none.unmatched], [0, [], []]);
});

test("VD-622.08 nobody can buy yet: the page of sales says not open, holds no number and writes nothing", async () => {
  await released(Date.now());
  const { channel_id: channel } = await rowOf(
    "select channel_id from app.dramas where owner_id = $1 limit 1",
    [creator.id],
  );
  const written = async () => {
    await admin.query("select pg_stat_clear_snapshot()");
    return rowOf(
      "select sum(n_tup_ins + n_tup_upd + n_tup_del)::int as rows from pg_stat_user_tables where relname not like '%session%'",
    );
  };
  await new Promise((done) => setTimeout(done, 1200));
  const before = await written();
  assert.deepEqual(await get(`channels/${String(channel)}/sales`), {
    status: 200,
    body: { state: "not_open", statement: null },
  });
  await new Promise((done) => setTimeout(done, 1200));
  assert.deepEqual(await written(), before);
});
