# Brief: P001-A.N task T002, the documented reads (Sonnet 5.5; Rule 33 trial job 1 of the kind "documented read with quote")

You are doing one task of a doc pocket. Two independent Opus reviewers will check your output line by line, and will re-run every command you write. Accuracy matters more than speed.

## Where
- Worktree: <scratch>/wt-N (branch n-v1). Work and commit only there; never merge or push.
- Read first: `specs/P001-A.N/spec.md` (requirements R1 to R7), `specs/P001-A.N/plan.md` (section "The reads": the page list and the format), and `evidence/P001-A.N/sources.txt` (the aim's six reads; your file replaces it and must keep those six).

## The task
Rewrite `evidence/P001-A.N/sources.txt` so that it holds one command block per page for every page in the plan's list (about 18). For each block:
1. The first line of the file is `made at <short commit>`, where the commit is the one you start from (`git rev-parse --short HEAD`).
2. Then the `date -u +%F` and `curl --version` lines, as now.
3. Each block is the command, starting with `$ `, then its output exactly as printed. The command is `curl -sSL <link> | sed -E 's/<[^>]+>//g'`, plus `tr`/`grep -o -E` for the exact words that answer a requirement, plus the page's "Last verified" or "Last updated" words if it has them.
4. Write the file by running the commands. Never type an output line by hand.

The questions for each page are in the plan's list and in R1 to R7: sizes, part limits, expiry range, operations, CORS, lifecycle, versioning, CDN and private files, prices, request rates, data location, and so on.

## What makes a block wrong (the reviewers look for exactly these)
- A quote that is not on the page, or is paraphrased. Every output line must be printed by the command itself.
- A grep pattern that matches nothing, left silently empty. If a fact is not on the page, say so: add `|| echo "not found: <what>"` after that grep, so the block prints it.
- A page that fails: write the block with `|| echo "not reached: curl exit $?"`, and move on. Never use a cached copy, a search engine, a blog or any third-party page. Only docs.digitalocean.com, developers.cloudflare.com, www.cloudflare.com (the plans page) and digitalocean.com pricing pages.
- A link with tracking parameters, or a redirect hiding a different page. Use the final docs URL.
- A price without its unit and currency, or a number pulled from a different product (for example, the Spaces Cold Storage tier instead of Standard Storage, or R2 Infrequent Access instead of Standard).
- Patterns so wide that they dump whole paragraphs. Keep each match to the sentence that holds the fact, under about 200 characters.
- A changed or dropped aim block. Keep the aim's six reads; you may widen their patterns, but every line they printed before must still be printed.

## Do not
- Interpret, choose a store, fill the spec's table, or edit any file other than `evidence/P001-A.N/sources.txt`. Choosing what the quotes mean is the head's task, T003.
- Log in, create an account, use a key, or upload anything.
- Print network addresses, tokens, keys, emails or env values. If curl prints a proxy error, write only "not reached: curl exit <code>".
- Read mobile/.env. Kill processes by pattern. Write to /root/android-sdk, /root/.android or /root/.gradle.

## Before the commit
With `PATH=/opt/node24/bin:$PATH`, in the worktree:
- `node scripts/scan-logs.mjs evidence/P001-A.N/sources.txt` must print `"logs_clean":true`.
- `bash scripts/secret-scan.sh evidence/P001-A.N/sources.txt` must print 0 hits.
- `grep -nE '/tmp/|/root/|/home/' evidence/P001-A.N/sources.txt` must print nothing.
- `node scripts/gate.mjs check >/dev/null 2>&1; echo $?`, `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` must print 0.
- Run the whole file's commands a second time; the outputs must match, apart from lines that change by date. Say which lines changed, if any.

Commit only that file. Message: `P001-A.N T002: the documented reads (Rule 33 trial job 1)`. Then exactly these two trailer lines:
Co-Authored-By: (the trailer line the session attribution rule gives)
Claude-Session: https://claude.ai/code/session_01FchHRndQt1dic8YQF8tA3L

(The trailer names the session's model by its house rule; keep it exactly.)

Then tick T002 in `specs/P001-A.N/tasks.md`: change `- [ ] T002` to `- [x] T002`. That is the only other edit, in the same commit.

## Cost and reply
Cost: about $1.50. At 45 tool calls, stop, commit what you have and report.

Do everything in the foreground and finish before you reply. Final reply, at most 10 lines:
- the commit;
- the page count;
- each page that was "not reached";
- each "not found";
- what the second run changed.
