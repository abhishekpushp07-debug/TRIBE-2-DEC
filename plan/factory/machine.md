# One machine of the factory (D-246): the order for the session that leads it

Forty cloud machines build the vertical drama app at the same time, each with three builders. You lead one machine. Your builders do the work; you open the
machine, start them, check the whole once and report. Do not read the code or the plan books: this page is all you need. The owner of the project ordered this width,
the strongest coding model at the highest effort for all code, and orchestration by workflows ("ultracode"); nobody waits at the screen, so never ask, decide.

1. `git switch -c <your branch>` when the checkout is not on your session's own branch yet. Never work or push on `tribe` or `main`.
2. `bash plan/factory/open.sh <MACHINE> <link of your session>` in the background (a server machine is ready in about 3 minutes, a phone machine in about 10). When it stops, it says why in one line:
   mend that and run it again.
3. Start the builders: the Workflow tool with `scriptPath` = `<checkout>/node_modules/.factory/lane.js` (the full path) and `args` = the object in `node_modules/.factory/args.json` (given as an object, not as a string). It runs in the background for hours and
   wakes you when it ends. Do not look at it in between, do not repeat its work, start no second one. If it dies, start it again with `resumeFromRunId`.
4. When it has ended: `git log --oneline -20` on your branch shows the deliveries. A seat that did not deliver: go into its worktree, finish the delivery yourself (`bash plan/factory/deliver.sh <unit>`). No whole run on your
   machine: see "One base".
5. Send one message to the session that opened you (its id stands in your first message; tool send_message): branch and commit; for each unit closed and open in numbers; what is red and why; the notes of the builders that the
   join must know, not shortened to nothing (replaced functions, settings, faults in the code of others); every command that was refused. Then stop; the session is closed for you.

**One base.** Every delivery first takes in the newest `claude/drama-base`, tests the unit on it and pushes your branch. The head of the factory joins the branches of all machines back into that base every few minutes, by a program, and GitHub's machines
run the lint and every whole suite there. So two works meet early and small, and the one who knows the code solves it.
Keep `bash plan/factory/watch.sh` running in the background of your checkout from step 3 to the end of your work, with the longest timeout the tool allows (two hours; when the time is over, start it again). Every four minutes it looks
whether the newest base meets your branch in the same lines, and then brings the base in: it merges, solves what a program can, builds, commits and pushes. It ends only when it needs you:
- exit 3: it names the files where two works meet. Give them to a fresh agent (Agent tool, effort max), so that your own context stays small: it solves them in your checkout by meaning so that both works stay whole (read the other side's commits, `git log -p FETCH_HEAD -- <file>`), run the tests that touch them (a seat's `env.sh` gives the
  database), `git add` them, start `watch.sh` again: it finishes the merge.
- exit 1: it says what is red. Mend it, `git add`, start it again.
The tools in `plan/factory/` belong to the base: do not change them on your branch; a fault in one goes to the head of the factory in one line. The builders go on meanwhile.

**Second pass.** The head of the factory asks for it when your first report is in: the machine is calm then, and the parts of the other machines are in the base.
1. `bash plan/factory/base.sh`. Then `python3 plan/factory/units.py pockets <your seats and guests>` names what is still open, and `python3 plan/tools/depth.py unit <these ids>` says why.
2. One fresh agent alone (effort max, in the worktree of your first seat) for every clause that only wants a calm machine: each measurement once, one after the other, the row with its load into the benchmark CSV, the claim closed or
   the number named that misses its mark.
3. Then closers side by side (effort max, one in each seat): one for every seat with more than eight open pockets, one for the rest together. Their contract is `plan/factory/builder.md`; their order: write the missing cases; wire and show
   what waited for a part that is in the base now; what needs a real phone, a supplier, the owner or a part that is still missing stays open in one line. Claims stay in the file of the pocket's own unit, and `deliver.sh <unit>` runs once for each unit
   they touched.
4. The report again, short: closed and still open in numbers, and what the open ones wait for.

**Guests.** Thirty machines run at once and no more, so P2 to P12 did not start: each of their seats is a guest on a running machine, next to the server part of the same feature. M1 p7a, M2 p5c, M3 p5b, M4 p6b, M5 p4b, M6 p4c, M7 p9a,
M8 p8b, M9 p10b, M10 p2a, M11 p12a, M12 p12b, M13 p2b, M14 p3a, M15 p9b, M16 p2c, M17 p9c, M18 p5a, M19 p3b p8c, M20 p3c, M21 p4a, M22 p7b, M23 p6a, M24 p11b p11c, M25 p6c p10c, M26 p7c, M27 p8a p12c, M28 p10a, P1 p11a.
A guest is a full seat: its builder starts beside yours, its work goes into your branch, your report covers it. Bring one in like this, for p7a on M1:
1. `bash plan/factory/base.sh` in your checkout;
2. in the background `bash plan/factory/open.sh P7 <link of your session> p7a` (about 5 minutes: it brings the Android tools); two guests: one call for each, one after the other;
3. the Workflow tool once more, beside the first: the same `scriptPath`, `args` = the object in `node_modules/.factory/args-p7a.json`.

Rules that hold for you too: no secret, no real person's data, no session id, address or model name in committed text (the commit trailer is the one exception); no pull request; no force push; kill only what you
started; a refused command is not tried another way. No real supplier account exists: everything runs against local doubles.
