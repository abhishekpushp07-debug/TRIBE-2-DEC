# Plan 08 · The depth plan: 125 planning pockets, 2,525 build pockets, 90 out of 100 on 180 parameters

The owner's order of 22 December 2026, verbatim: "मैं चाह रहा हूँ कि तुम 125 pocket use करो sirf, 2,525 pocket का depth plan बनाने के लिए apne brilliance ko use krke. ये 2,525 pocket में हमारा YouTube के 180 parameter पे
90/100 at all 180 parameters के level पे बन जाना चाहिए, vertical drama app।" The design stays the one of `plan/07-drama-first.md`; its 225 pockets are now the 225 parents of the 2,525
(`plan/drama-pockets.csv` keeps their one-line aim).

## Where things are

| File | What it holds |
|---|---|
| `plan/depth/pockets.csv` | the 2,525 pockets: what, proof, checks, needs, where, risk, status, commit |
| `plan/depth/checks.csv` | 1,193 checks: 100 points for each parameter, how each is measured, what it needs |
| `plan/depth/parameters.csv` | the 180 parameters: YouTube today with its source, the most we can prove alone, what 90 hangs on |
| `plan/depth/rulings.md` | 55 decisions that bind every pocket |
| `plan/08b-yardstick-180.md` | the same 180 lines, readable |
| `plan/tools/depth.py` | `check`, `score`, `unit VD-112` (a builder's sheet), `done VD-112.01 --commit <sha>` |

## How the score works

- Each parameter has 100 points, split over 5 to 7 checks. 100 is YouTube's own level for vertical drama on a phone in India; where YouTube has no such thing, the best of the drama apps.
- A check counts only when every pocket behind it is done, and a pocket is done only when its proof ran and the commit is in the ledger. `depth.py score` adds it up; nobody types a score.
- Every parameter that touches a server has at least one check at the load of one million viewers (ruling 17).

## What the plan reaches, honestly

- 154 of 180 parameters can reach 90 with our own build and real phones. 47 of these need a real Android phone for it.
- 26 cannot reach 90 without something only the owner or real viewers can give. Everything up to that last step is in the plan, built and tested with a stand-in.

| What is missing | Parameters held below 90 until then |
|---|---|
| Payments open (company, supplier, tax) | charge for a series, seller steps, earnings, access after paying, copy protection (DRM) |
| Accounts of the owner | alerts and quiet hours (Firebase), forgot access (SMS sender), fast takedown and first picture (edge account), sharing (domain, signing key), TV (Cast) |
| Paid supplier contracts | one million at once, supplier fails, cost is known |
| Real viewers and readers | personal feed, stalls, play success, voice search, held comments, automatic captions, accuracy of the nudity check |
| Named people | grievance officer, consent texts, help for creators |
| After Android | iPhone app, 55 |

## The 125 planning pockets

| Phase | Pockets | What they did | Result |
|---|---|---|---|
| A. Yardstick | 1 to 25 | one pocket for each of the 18 groups; the scale; the load numbers; the view rule; the rivals' level where YouTube has nothing; the sources; the list of what only the owner can give; the first 19 rulings | 180 parameters, 1,193 checks, each parameter exactly 100 points |
| B. Depth, backend | 26 to 50 | three parents each: VD-101 to VD-325 | base, catalogue, upload, conversion, playback |
| C. Depth, product | 51 to 75 | three parents each: VD-401 to VD-625 | feed, search, community, studio, selling |
| D. Depth, trust, phone, load | 76 to 100 | three parents each: VD-701 to VD-925 | safety, law, Android, million-viewer proof |
| E. Trial of the plan | 101 to 125 | six independent critics with 30 parameters each; 75 pockets replaced and 96 rewritten; rulings 20 to 53; circles, repeats and gaps removed; the running lanes corrected; the checker proved on planted faults; ledger and register | `depth.py check` passes |

## The 2,525 build pockets

| Phase | Parents | Pockets | High risk |
|---|---|---|---|
| 1. Base and catalogue | 25 | 220 | 94 |
| 2. Upload and video factory | 25 | 304 | 122 |
| 3. Playback and edge | 25 | 304 | 162 |
| 4. Feed, search, discovery | 25 | 275 | 98 |
| 5. Watching and community | 25 | 281 | 102 |
| 6. Studio and selling | 25 | 273 | 96 |
| 7. Safety, rights, law, accounts | 25 | 250 | 165 |
| 8. Android app | 25 | 383 | 69 |
| 9. Million-viewer proof and launch | 25 | 235 | 118 |
| **Total** | **225** | **2,525** | **1,026** |

## How it is built

- A builder gets one sheet (`depth.py unit`) with 15 to 40 neighbouring pockets, writes the tests first, and hands back proofs, not promises.
- One independent review by risk, one fix round, one closure check, then the pockets are marked done with the commit.
- Order: server parts of phases 1, 2, 3, 5 and 7 (running), then 4 and 6, then the Android app, then the load proof. The iPhone app is last.
- Inside a phase the pockets that carry the most points and the most risk go first. When money or days run short, the cut is from the bottom of that list, never from the checks.
- The hard limit of $17,000 (D-230) stands above this plan. The cost of a pocket is measured on the first eight lanes and written here before the next lanes start.
