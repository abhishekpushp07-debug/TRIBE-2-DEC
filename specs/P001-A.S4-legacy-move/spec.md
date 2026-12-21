# P001-A.S4 · Evidence for the legacy move

The 8 December draft is preserved at `s4` commit `d4ed0ff`, in
`specs/P001-A.S4-legacy-move/{spec,plan,tasks}.md`. This branch starts at
`tribe` commit `73ae061`. D-168 and D-219 replace the draft's R5 comparison.
D-178 removed the old map test. D-233 permits independent work on a branch.

Keep R1–R4 and R7 for the actual move. Preserve every tracked blob and mode in
`backend/`, `frontend/`, `mobile/` and `test_reports/` below `legacy/emergent-v1/`.
Remove active dependencies on those paths. Update build, gate, lint and scanner
paths. Move the six app-only scripts and tests listed in the old plan and remove
the tracked root `.gitconfig`. Keep the map unchanged until integration (D-220).

## R5 · Compare test names around the move

A reviewer can compare two directories of Node reporter files without rerunning
a layer. One JSON object names each difference, including a pass lost even when
another pass takes its place. Use the layer, relative file, event kind and full
path of names together. Failure text never belongs in the comparison.

- R5a. Read a nonempty report for every Makefile test layer in each directory.
  Reject malformed, truncated or duplicate events, skipped cases and todo cases.
  Tests cover missing layers, invalid records, duplicate identities and skips.
- R5b. Report additions, losses, changed outcomes and inherited failures. Fail
  on any missing name, any new failure or a changed failure type. A fixed failure
  or new pass may proceed. Tests cover unchanged runs, name collisions, a lost
  pass, a changed failure and a new failure.
- R5c. Match the existing reporter format. Order is irrelevant. Never reproduce
  failure messages, including in input errors. Test with real Node events.

Assume clean, separate runs from the move's parent and the move commit. The
collector must prove each layer completed. These fixtures prove only the reader.
The real runs, review of each deliberate removal, scanner adoption (P005-A.U),
D-233 review and the move itself are outside this checkpoint.
