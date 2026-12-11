# The two book sets, and how to use them together

There are two sets of V3 books. Use both: each has things the other does not.

| Set | Folder | Books | What it is best at |
|---|---|---|---|
| **G** (ChatGPT) | `docs/books/gpt/` | `TRY_01_Mission_Focused_V3.pdf`, `TRY_02_Engineering_Focused_V3.pdf` | 180 units (S shared engine, V video and live, L classes, R micro-drama, M fan club, T money and trust), the 36-step eight-week plan, and named suppliers (LiveKit, Mux and Cloudflare Stream, Razorpay). The build guide's 100 phases are built on these units. |
| **C** (Claude) | `docs/books/claude/` | `TRY_01_Product_V3.pdf`, `TRY_02_Engineering_V3.pdf` | 111 features (A01 to G24), each with: a brief, nine tests written first, tables with row security, endpoints, screens with every state, a founder check on two phones, and a first task. |

Both sets are 1,000 pages. Never read a whole book. Read by page range:

```
pdftotext -f 401 -l 405 -layout docs/books/gpt/TRY_02_Engineering_Focused_V3.pdf -
```

## For every pocket

1. Start from the guide phase file (`memory/product/TRIBE-BUILD-GUIDE/phases/`). It names the units. `CROSSWALK.md` lists the pages of every phase, feature and unit in both sets, so one grep finds them: `grep -n 'P013' docs/books/CROSSWALK.md`.
2. Read those units' pages in set G.
3. Find the same topic in set C using `CROSSWALK.md`, and read those pages.
4. Build to the union of both:
   - every rule and every test that either set asks for;
   - every screen state that either set describes.

## When the two sets disagree

1. **Platform and stack:** `CLAUDE.md` wins.
   - Both sets describe a React Native or Expo phone client. For this project, that means the native Kotlin Android app (Jetpack Compose, Media3).
   - Use the books' behaviour, screens, contracts and tests. Never their React Native or Expo code.
2. **Safety, privacy, money and access rules:** the stricter rule wins.
3. **Supplier choices** (live rooms, video, payments): set G's named suppliers are the starting point. A measured benchmark can overturn them, with the decision recorded.
4. **Anything else:** choose, then record the conflict, the choice and the reason in `plan/conflicts.md`. Never choose silently.
