export const meta = {
  name: 'pocket-build',
  description: 'Build one pocket version test-first in its own git worktree, under decisions already made',
  whenToUse: 'A pocket version is decided (register entries, review findings to type); one builder agent does it on a separate branch that the orchestrator merges',
  phases: [{ title: 'Build', detail: 'one builder agent in its own worktree' }],
}

const p = args
const SESSION = 'https://claude.ai/code/session_01FchHRndQt1dic8YQF8tA3L'
const RULES = `HARD RULES
1. Work only inside your worktree ${p.worktree} (a git worktree of /home/user/tribe-2-dec, branch ${p.branch}, starting at commit ${p.base}) and your scratch folder ${p.scratch}. Never edit, check out, reset, stash or commit in /home/user/tribe-2-dec or in any other worktree. Never push. Never delete branches. Other worktrees under the scratchpad belong to other agents: read-only for you.
2. Files you may change: ${p.mayEdit.join(', ')}. Files you must not change (I merge them myself): ${p.mustNotEdit.join(', ')}. Write what those need into ${p.scratch}/proposals.md: the whole text of every decision-register entry you propose (D-NEW-1, D-NEW-2 ...; keep the register's format: Status, Evidence, Options, Choice, Reason, Undo), ONE report line for ${p.pocket} version ${p.version} (decision D-177: one line per pocket, with the commit, the test count and the net change in lines), and any HANDOFF.md lines.
3. Do not run scripts/progress.py update, mark, seed, add or record against the real ledger or the real evidence folders: I record after merging. Save your final green run to ${p.scratch}/green.txt (first line: the exact command and the commit).
4. Node 24: PATH=/opt/node24/bin:$PATH (the default node is 22). Run node tests with --test-reporter=spec and with NODE_TEST_CONTEXT unset. node_modules in your worktree is a symlink to an installed copy: npx eslint and npx tsc work; never run npm install. Python tools: ruff is /root/.local/bin/ruff; mypy is python3 -m mypy.
5. The repository is public. No committed file may hold a secret, token, password, proxy address or proxy behaviour, personal data, a UUID or other machine-internal identifier (for example a cgroup path), or a path under <scratch> (write that prefix as <scratch>). Never print the value of an environment variable whose name suggests a secret or JVM options. Before every commit run, on the staged files: node scripts/scan-logs.mjs <files>, a grep for <scratch-id> and for UUIDs, and node scripts/gate.mjs check. All must pass.
6. Tests first (CLAUDE.md section 4, decision D-163): write or change the tests first, then record the red run with node scripts/redlog.mjs record ${p.pocket}.<new id> --covers <production files> -- node --test --test-reporter=spec <test files>, BEFORE the production files it covers change. It accepts only an assertion failure, and the id must not exist yet in evidence/redlogs. Each new test must fail on its own requirement, not on a shared shape check. Commit spec, plan, tasks, tests and the red log first; then the code. Code written before its test is deleted and redone from the test.
7. Commit only on your branch. First line of each message: "${p.pocket} version ${p.version}: <what>". End every message with these two lines:
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: ${SESSION}
8. Findings to answer (if any are given below) are typed as decision D-172 says: "breaks R<n>" (fixed test-first, naming the test), "new requirement" (accepted only with the rule that needs it, else rejected as "not needed, D15"), or "cut". A finding that the new design makes impossible is answered as "gone by design" with the reason you can show. Nothing is silently dropped; report the mapping.
9. D15 and D16 (CLAUDE.md section 1.2; the owner's Diamond Rules 15 and 16: "simplicity first: minimum code, any overengineering shows at a glance" and "question every single big picture abstraction, and ruthlessly cut the number of branches and LOC by 2-4x. have extreme simplicity, strictly typed code, discriminated unions, and look up ai linting rules"): before writing code, question the big picture: the fewest files, commands and mechanisms that meet the requirements; no option, mode, wrapper, helper or layer without a requirement or two real users; no code for a runner, format or case that nothing produces today; no defensive check for a state that cannot happen; no comment that repeats the code. After green, a simplify pass with before and after numbers (code lines, and cyclomatic complexity per function: JavaScript npx eslint --rule '{"complexity":["warn",1]}'; Python ruff --select C901 with lint.mccabe.max-complexity=1). Strict types: Python passes python3 -m mypy --strict and ruff --select ANN,C901 (max-complexity 10); JavaScript files get // @ts-check with JSDoc types, no type-assertion casts, and pass npx tsc --noEmit --allowJs --checkJs --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --skipLibCheck --target es2023 --module nodenext --moduleResolution nodenext --types node <file>, and ESLint with --rule '{"complexity":["error",10],"max-depth":["error",3]}'. States with variants are discriminated unions (Python: Literal-tagged dataclasses or TypedDicts handled by one exhaustive match with assert_never). Save the exact lint and type-check commands and their output in evidence/${p.pocket}/lint.txt.
10. Planted defects: evidence/${p.pocket}/mutations.py (keep its header's usage line; the one shared runner of decision D-173 does not exist yet), at least one defect per requirement plus every defect a reviewer showed surviving; run it only in a throwaway git worktree of your branch under ${p.scratch} (remove it afterwards); commit mutations.txt. Every defect must be caught; a survivor means a missing test, added test-first.
11. The harness layer at your starting commit and at your final commit: PATH=/opt/node24/bin:$PATH node --test --test-reporter=spec scripts/test/*.test.mjs, saved as evidence/${p.pocket}/suite-before-harness.log and suite-after-harness.log with the command and commit on the first line (replace older files). At ${p.base} it has 101 tests and 7 failures, all inherited; the failing set must stay the same apart from failures this pocket fixes; name each change.
12. Other sessions and reviews run tests on this machine at the same time: timing-based tests need margins that hold under load.
13. Decision D-170: evidence/ holds outputs only. Delete this pocket's superseded outputs and copies (version-N folders, pre-simplify copies); a before-and-after number names the commit and path it was measured at, so git show brings the old file back.
14. Your final answer is data for the orchestrator (the structured output). Be exact: commit hashes, counts, file paths, net lines.`

const SCHEMA = {
  type: 'object',
  properties: {
    pocket: { type: 'string' },
    branch: { type: 'string' },
    commits: { type: 'array', items: { type: 'object', properties: { hash: { type: 'string' }, subject: { type: 'string' } }, required: ['hash', 'subject'] } },
    green: { type: 'object', properties: { command: { type: 'string' }, tests: { type: 'number' }, pass: { type: 'number' }, fail: { type: 'number' }, file: { type: 'string' } }, required: ['command', 'tests', 'pass', 'fail'] },
    red_logs: { type: 'array', items: { type: 'string' } },
    mutations: { type: 'object', properties: { planted: { type: 'number' }, caught: { type: 'number' }, file: { type: 'string' } }, required: ['planted', 'caught'] },
    sizes: { type: 'string', description: 'before and after: code lines, decision points, highest function complexity, for the production file(s) and the test file(s); net change in lines' },
    harness: { type: 'string' },
    findings: { type: 'array', items: { type: 'object', properties: { source: { type: 'string' }, index: { type: 'string' }, type: { type: 'string', enum: ['breaks', 'new requirement', 'cut', 'gone by design', 'rejected'] }, resolution: { type: 'string' } }, required: ['source', 'index', 'type', 'resolution'] } },
    proposals_file: { type: 'string' },
    open_issues: { type: 'array', items: { type: 'string' } },
    owner_actions: { type: 'array', items: { type: 'string' } },
  },
  required: ['pocket', 'branch', 'commits', 'green', 'red_logs', 'mutations', 'sizes', 'harness', 'findings', 'proposals_file', 'open_issues'],
}

const prompt = `You are the builder for pocket ${p.pocket} of the Tribe project, version ${p.version}, with the quality bar of CLAUDE.md (read sections 1.2 (Diamond Rules, especially D8, D15, D16), 4, 5, 7, 8 and 9 before you start).

THE JOB
${p.task}

WHERE
- Your worktree: ${p.worktree} (branch ${p.branch}, at ${p.base}). Everything you change happens there.
- Your scratch folder: ${p.scratch}.
- The pocket's spec, plan and tasks: ${p.specDir} in your worktree (Spec Kit, lean: spec.md, plan.md, tasks.md).
- Read these inputs: ${p.inputs.join('; ')}.

DECISIONS ALREADY MADE (follow them; if one is wrong, say why in open_issues and do the safest thing)
${p.decisions}

PROCESS (Spec Kit, CLAUDE.md section 4): update the spec to version ${p.version} (restatement, requirements R1..Rn each checkable, the tests list by exact name), the plan and tasks.md (exact file paths; task ids continue from the last one); write the failing tests; record the red log; commit; write the smallest code that passes; simplify pass; planted defects; evidence; the harness before and after; proposals.md. Then check your own work against the spec, every decision above and every finding once more before you answer.

${RULES}`

phase('Build')
const result = await agent(prompt, { label: `build:${p.key}`, phase: 'Build', schema: SCHEMA })
return result
