# Review lens measurement, 9 Dec 2026 (D-199)

What was measured: one review lens, the fact check of P001-A.I version 3d at commit 317cf0d, run as nine independent agents with the same prompt. Three of the lens's findings in that round's review are the known answers:

- K1: the report line has no complexity numbers (D16).
- K2: open issue 4 says no rule names a case that a rule does name.
- K3: review.md:105 still says D-NEW-1 has no options; :139 says it has them.

Runs S, A and B asked for one JSON report of at most 2,500 characters. Runs A and B differ only in one line: B loads the lean-context skill first. Runs U use prompt A with the cap replaced by "report every defect you can prove, with no limit".

How the numbers were taken: the harness records each model call's token counts (cache writes, cache reads and output). They are summed per run, each call counted once. Cost uses the API prices in the claude-api skill's table (cached 3 Nov 2026): Opus 5.5 $4 per million input tokens, $20 output, $0.20 cache read; Sonnet 5.5 $2, $10, $0.10; a 5-minute cache write is 1.25 times the input price. Minutes are the agents' wall time on a shared machine.

| Run | Model | Skill | K1 | K2 | K3 | Known | Cache writes | Cache reads | Output | Cost | Minutes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| S1 | Sonnet 5.5 | none | no | no | no | 0 | 100,016 | 1,871,535 | 8,105 | $0.52 | 1.0 |
| S2 | Sonnet 5.5 | none | no | no | no | 0 | 137,168 | 2,740,216 | 15,296 | $0.77 | 1.9 |
| S3 | Sonnet 5.5 | none | no | no | no | 0 | 166,679 | 4,939,494 | 21,069 | $1.12 | 2.8 |
| A1 | Opus 5.5 | none | yes | no | no | 1 | 366,436 | 31,670,429 | 141,383 | $11.00 | 21.1 |
| A2 | Opus 5.5 | none | yes | yes | no | 2 | 470,353 | 30,065,339 | 158,402 | $11.53 | 24.7 |
| A3 | Opus 5.5 | none | no | no | yes | 1 | 409,362 | 34,357,658 | 159,975 | $12.12 | 25.9 |
| B1 | Opus 5.5 | lean-context | yes | yes | no | 2 | 337,700 | 26,462,190 | 140,537 | $9.79 | 20.1 |
| B2 | Opus 5.5 | lean-context | yes | no | no | 1 | 330,323 | 27,622,576 | 133,998 | $9.86 | 20.4 |
| B3 | Opus 5.5 | lean-context | yes | no | yes | 2 | 308,604 | 25,622,814 | 127,823 | $9.23 | 18.0 |
| U1 | Opus 5.5 | none, no cap | yes | no | no | 1 | 478,817 | 31,897,533 | 150,531 | $11.79 | 23.1 |
| U2 | Opus 5.5 | none, no cap | no | yes | no | 1 | 445,728 | 28,934,563 | 134,666 | $10.71 | 21.8 |
| U3 | Opus 5.5 | none, no cap | yes | no | no | 1 | 428,479 | 25,383,031 | 150,526 | $10.23 | 22.9 |

Result [measured]:
- Sonnet 5.5 found none of the known findings in 3 runs (0 of 9), at about 93% lower cost. The owner's order of the same evening then moved the non-crucial review lenses to Sonnet, with checks (D-199, CLAUDE.md section 12.2).
- With lean-context, the median run cost 15% less (10% to 24% between runs) and found 5 of 9 against 4 of 9; each arm found all three between its runs.
- No single run found all three. Without the cap (U), each run still found one of the three, and other real defects that the known list does not hold: the cap was not what limited recall.
- One reviewer is not enough. Over the nine Opus 5.5 runs (A, B and U), one run found 44% of the known findings on average; any two runs together found 66%, and any three 78%. All three were found by 0 of the 9 single runs, 5 of the 36 pairs and 33 of the 84 triples (computed from the K1 to K3 columns above). K1 was found in 7 of 9 runs, K2 in 3 and K3 in 2. These are minor findings of one lens of one pocket: the rule they support (at least two reviewers per lens) is measured again on later reviews.
