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
run the lint and every whole suite there. So two works meet early and small, and the builder who knows the code solves it. When a message names files of your branch that meet others: merge the base in your checkout (under the lock, as in step 1 below), solve them by
meaning so that both works stay, build, run the tests of both sides, commit through the hook, push.

**Guests.** Thirty machines run at once and no more, so P2 to P12 did not start: each of their seats is a guest on a running machine, next to the server part of the same feature. M1 p7a, M2 p5c, M3 p5b, M4 p6b, M5 p4b, M6 p4c, M7 p9a,
M8 p8b, M9 p10b, M10 p2a, M11 p12a, M12 p12b, M13 p2b, M14 p3a, M15 p9b, M16 p2c, M17 p9c, M18 p5a, M19 p3b p8c, M20 p3c, M21 p4a, M22 p7b, M23 p6a, M24 p11b p11c, M25 p6c p10c, M26 p7c, M27 p8a p12c, M28 p10a, P1 p11a.
A guest is a full seat: its builder starts beside yours, its work goes into your branch, your report covers it. Bring one in like this, for p7a on M1:
1. in your checkout `git fetch -q origin claude/drama-base`, then `flock .git/deliver.lock git merge --no-edit FETCH_HEAD` (of generated files that meet take either side, the next delivery makes them anew);
2. in the background `bash plan/factory/open.sh P7 <link of your session> p7a` (about 5 minutes: it brings the Android tools); two guests: one call for each, one after the other;
3. the Workflow tool once more, beside the first: the same `scriptPath`, `args` = the object in `node_modules/.factory/args-p7a.json`.

Rules that hold for you too: no secret, no real person's data, no session id, address or model name in committed text (the commit trailer is the one exception); no pull request; no force push; kill only what you
started; a refused command is not tried another way. No real supplier account exists: everything runs against local doubles.
