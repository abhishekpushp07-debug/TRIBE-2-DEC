# One machine of the factory (D-246): the order for the session that leads it

Forty cloud machines build the vertical drama app at the same time, each with three builders. You lead one machine. Your builders do the work; you open the
machine, start them, check the whole once and report. Do not read the code or the plan books: this page is all you need. The owner of the project ordered this width,
the strongest coding model at the highest effort for all code, and orchestration by workflows ("ultracode"); nobody waits at the screen, so never ask, decide.

1. `git switch -c <your branch>` when the checkout is not on your session's own branch yet. Never work or push on `tribe` or `main`.
2. `bash plan/factory/open.sh <MACHINE> <link of your session>` in the background (a server machine is ready in about 3 minutes, a phone machine in about 10). When it stops, it says why in one line:
   mend that and run it again.
3. Start the builders: the Workflow tool with `scriptPath` = `<checkout>/node_modules/.factory/lane.js` (the full path) and `args` = the object in `node_modules/.factory/args.json` (given as an object, not as a string). It runs in the background for hours and
   wakes you when it ends. Do not look at it in between, do not repeat its work, start no second one. If it dies, start it again with `resumeFromRunId`.
4. When it has ended: `git log --oneline -20` on your branch shows the deliveries. A seat that did not deliver: go into its worktree, finish the delivery yourself (`bash plan/factory/deliver.sh <unit>`). Then once, on the
   quiet machine: the build, `make lint`, and the test files that the proofs files of your units name, with the output in a file. Mend what is red, commit through the hook, push your branch.
5. Send one message to the session that opened you (its id stands in your first message; tool send_message): branch and commit; for each unit closed and open in numbers; what is red and why; the notes of the builders that the
   join must know, not shortened to nothing (replaced functions, settings, faults in the code of others); every command that was refused. Then stop; the session is closed for you.

Rules that hold for you too: no secret, no real person's data, no session id, address or model name in committed text (the commit trailer is the one exception); no pull request; no force push; kill only what you
started; a refused command is not tried another way. No real supplier account exists: everything runs against local doubles.
