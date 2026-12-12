# P001-A.U · Findings report: retired

The guide's pocket U, "Findings report" (memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:75): write `try/P001/findings.md`, with every claim labelled measured, inferred or guessed.
Retired by D-195 (plan/02-decision-register.md:702, :709, :713): one report line per pocket with labelled claims replaces findings.md (CLAUDE.md:394-398; D-177, register :377); C-014 maps a findings report to the phase report plus the register (plan/conflicts.md:28).
Lines are cited at 479408d; "register" is plan/02-decision-register.md.

## Requirements

- **R1.** Each P001-A pocket's findings go in its section of reports/P001-A.md, a summary of at most 5 lines and one report line (CLAUDE.md:394-396), every claim labelled [measured], [inferred] or [guessed], and a guessed claim is not done (CLAUDE.md:397); a document's fact is `documented` in a register entry, with its link and read date, and [inferred] in a report line (D-195, register :715).
- **R2.** The automatic label check on reports/*.md comes with P005-A.U (D-175, register :340); today `make numbers` reads only the first build's report files (Makefile:33-34).
- **R3.** A finding that needs a decision goes in the register when the decision is taken (CLAUDE.md:379); P001-A.X checks that every finding of C to W has its entry or a reason (reports/P001-A.md:33).
- **R4.** The first build's memory/product/try/P001/findings.md stays as it is, reference only (CLAUDE.md:24).
- **R5.** No test and no documented fact is handed on.
