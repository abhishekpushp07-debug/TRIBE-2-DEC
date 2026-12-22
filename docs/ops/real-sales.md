# Opening real sales

No money moves on Tribe today. A creator can plan a price and put a drama behind the lock, codes open it, and a stand-in for payments runs on a developer's own machine only. This list is the switch for real money: it stands in `packages/policy/src/sales.ts` as well, a test keeps both the same, and while one step is open the server says "no sales" and does not start with a real payment supplier.

| Step | Who does it | State |
|---|---|---|
| Payment account | Owner | open |
| Legal seller | Owner with a lawyer | open |
| Tax advice | Owner with a tax adviser | open |
| Price rules | Owner | open |
| First real payment | Owner | open |

**Hinglish mein:** Abhi Tribe par koi paisa nahi chalta. Ye paanch kaam jab tak poore nahi hote, server asli bikri band rakhta hai. Paanchon kaam sirf aap kar sakte ho; Claude sirf taiyari karta hai.

## What each step needs

1. **Payment account.** An account in the business's name with a payment supplier that serves India: a business bank account, PAN, and the papers the supplier asks for. Done when the supplier has approved the account and its test keys work. The keys go into the host's settings, never into the repository or a chat.
2. **Legal seller.** Who sells to the viewer: Tribe or the creator. This decides whose name stands on the bill, who refunds and who answers a complaint. Done when a lawyer has confirmed it in writing and the terms, the refund rules and the creator's agreement say the same.
3. **Tax advice.** GST on what the viewer pays and on Tribe's share, tax held back from creators, and what each needs before the first payout. Done when a tax adviser has answered these in writing.
4. **Price rules.** The lowest and the highest price, the share of the creator, and what happens to a running plan when its price changes. Done when the rules are written down and the app says them before a creator switches a plan on.
5. **First real payment.** One small payment by the owner with a real card or UPI, then its refund. Then ten real payments, each measured from the payment to the first picture of episode 6: 10 seconds at most. Done when all ten are in `benchmarks/`.

When a step is done, its state changes to `done` in `packages/policy/src/sales.ts` and in the table above, in one commit that says what was seen.
