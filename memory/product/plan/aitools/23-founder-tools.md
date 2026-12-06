# AItools · Founder tools tab (520 BF cards + 18 campus presets)

- **Source:** the owner's PDF *BrokeFounder 520 Tool Prompts for College Campus* (4 Dec 2026 IST, 287 pages), uploaded on 2026-12-03.
  - Text: `../../research/sources/brokefounder/book.txt`
  - Roster: `tools/founder-roster.md`
  - Data: `../../research/sources/brokefounder/roster.json`
- **Owner direction (2026-12-03):** "Ye sab bhi chahiye ek tab bana kar tools me. Founder tools. Phase jo tools banaoge usi me."
- **Decision:** D-37.

## 1. Where it lives
- Founder tools is a **second tab inside AItools**, alongside the existing file tools (96 tools across PDF, image, ZIP, RAR, CAD and OCR). It uses the same project, shell, registry, five gates and release flow.
- The book proposes "Colleges → Founder Studio" inside the campus app. The owner chose the Tools tab instead, so **Tribe's five buttons stay exactly as they are**, and Tribe reaches it only through the existing Profile → Tools link (Tribe 7 P6, Tribe 67).
- AItools stays a separate Emergent web project with no shared login or data (D-18). So, in v1:
  - Founder tools run **in the browser, in the session**, with deterministic engines.
  - Results are kept by **explicit export** or an on-device draft.
  - There is no cloud account.
  - Saved workspaces, teams, mentors and campus publishing (the book's waves 2–3) need an AItools account decision first. That is open item **FT-OPEN-1**, decided at the AItools Phase E/F gate, not before.

## 2. The book's five phases are our five gates
| Book phase | AItools gate (`21-five-gates.md`) |
|---|---|
| 1 Plan in depth | Gate 1 · Plan in depth |
| 2 Architecture | Gate 2 · Architecture |
| 3 Build | Gate 3 · Build the advanced tool |
| 4 Compare and improve | Gate 4 · Compare and beat |
| 5 Regression and rollout | Gate 5 · Regression |

Every BF card's own worked vectors, such as "₹10,000 MRR at 10% for two months = ₹12,100", become its Gate 1 oracle fixtures, unchanged.

## 3. How the book's A–Z maps onto AItools A–Z (one programme, no second track)
| Book phase | Goes into | Note |
|---|---|---|
| A Active app baseline | AItools **A** | One baseline covering both tabs |
| B Reference manifest (520 entries) | AItools **B**, the tool registry | One registry. Each entry has `tab = file \| founder`, a stable `BF-###` ID, the reference status (live or coming soon), the lane, and an alias |
| C Campus shell | AItools **D**, shell and design | Adds the "Founder tools" tab: search, categories, recent tools. Lazily loaded, so the file-tool bundles never load founder code and the reverse is also true |
| D Private ownership | AItools **E/F** + FT-OPEN-1 | v1 is session-only. Workspaces wait for the account decision |
| E Reusable local engines | AItools **C + H** | A decimal and minor-units kernel, formula versions, and a test-vector registry |
| F Work queues and providers | AItools **G** | Optional AI or provider lanes, each capped and kill-switched. The basic tool must work without any paid key |
| G Publication to Tribe | **Deferred** | Conflicts with D-18 (no shared data). It comes back only with a new owner decision |
| H–T Tool families | New **founder families FT-H … FT-T** (table below), next to file families I–T | — |
| U–Z Consistency → coverage | AItools **U–Z**, shared by both tabs | Z reconciles all 96 + 520 + 18 |

## 4. Founder families (each is the home of its BF cards)
| Family | Book phase | BF categories |
|---|---|---|
| FT-H | Money and pricing | Money & Metrics, Pricing |
| FT-I | Finance, equity and legal | Fundraising & Equity, Finance & Accounting, Legal & Admin |
| FT-J | Import and estimates | Export Analyzers, Engineering |
| FT-K | Launch and distribution | Launch, Social & Content |
| FT-L | SEO and web | SEO & Web |
| FT-M | Analytics experiments | Ads & Analytics |
| FT-N | Sales and customer success | Sales & Email, Customer Success |
| FT-O | PDF and images | PDF & Docs, Images. These **alias the existing file tools** where one exists, for example BF PDF Merge = `pdf-merge`: one engine, no copy |
| FT-P | Video, audio and brand | Video & Audio, Design & Brand |
| FT-Q | Writing and developer utilities | Writing & Text, Dev & Data |
| FT-R | Product, strategy and team | Product & UX, Idea & Strategy, Hiring & Team |
| FT-S | Productivity and trust | Productivity & Ops, Security & Privacy |
| FT-T | Campus presets | The 18 presets, built only after the BF cards they use have passed |

## 5. Order (added to `20-roadmap-a-z.md`)
1. AItools A → H as already planned. Phases A, B and D now also cover the founder tab.
2. **First pass:** the 6 file pilots, plus **3 founder pilots**. All three are low-dependency deterministic calculators with worked vectors in the book:
   - **BF-002 Runway Calculator** (120,000 ÷ 30,000 = 4 months)
   - **BF-009 Break-even Calculator** (₹1,00,000 ÷ (500 − 300) = 500 units)
   - **BF-004 MRR & ARR Calculator** (₹3,000 MRR and ₹36,000 ARR from the worked sample)
3. Then families are reopened in this order:
   1. FT-H, FT-Q: calculators and text, the lowest risk
   2. FT-O: aliases of file tools that have already passed
   3. FT-I, FT-M, FT-R, FT-S
   4. FT-J, FT-K, FT-L, FT-N, FT-P
   5. FT-T presets last

   Each family starts as Core and then expands. Cards that need a provider, legal review or paid API stay **Gated** until there is a written approval.
4. U → Z, shared.

## 6. Rules carried over from the book (they match the golden rules)
- One tool per pocket. Each tool has its own flag, and the server is authoritative for it.
- A tool stays hidden until all five gates pass.
- Never invent market size, traction, eligibility, pricing or competitor data. Every claim is labelled as user input, inference, source or unknown.
- No model ever sends, publishes, registers, applies or widens data access.
- Private inputs, prompts and source text stay out of telemetry.
- Calculations use decimal or integer minor units, with a formula version, typed "not applicable" results (division by zero, impossible percentages), and no currency mixing without a dated rate.
- Reference status ("live" on BrokeFounder) is **not** our status. Coverage is claimed only per tested scope (Phase Z).
- Use original screen design and wording. Do not copy the reference site's UI.
