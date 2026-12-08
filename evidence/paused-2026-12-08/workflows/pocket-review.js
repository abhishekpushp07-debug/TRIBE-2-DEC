export const meta = {
  name: 'pocket-review',
  description: 'Independent review of one finished pocket through several lenses (spec, break-it, reproduce, and optional fact check)',
  whenToUse: 'CLAUDE.md section 4 step 8: a reviewer that did not write the code reads the diff against the spec and tries to break it',
  phases: [{ title: 'Review', detail: 'independent lenses' }],
}

const REPO = '/home/user/tribe-2-dec'
const p = args
const BASE = `You are an independent reviewer for one pocket of the Tribe project. You did not write this code. Your job is to find real defects, not to praise.

CONTEXT
- Repository: ${REPO} (branch tribe). Use absolute paths. The project rules are in ${REPO}/CLAUDE.md (read sections 4, 5, 7 and 9, and the Diamond Rules D15 and D16 on simplicity and lint).
- Pocket: ${p.pocket}
- Spec: ${REPO}/${p.spec}
- Changed or new files: ${p.files.map(f => REPO + '/' + f).join(', ')}
- Evidence: ${p.evidence.map(f => REPO + '/' + f).join(', ')}
- How to run things here: ${p.notes}

RULES
- Do not edit, add or delete any file in ${REPO} or in any existing git worktree. You may run read-only commands and the pocket's own tests or commands. Put scratch files and any git worktree you make under <scratch>/scratchpad/review-${p.key}/ only, and remove worktrees you add (git worktree remove) before you finish.
- Report only defects you can show (a command and its output, or a file:line and the exact reason). Mark each finding severity: blocker (breaks a requirement or a rule), major, minor or nit.
- Type every finding (decision D-172 in ${REPO}/plan/02-decision-register.md): "breaks" (the pocket breaks a numbered requirement of its spec or a written rule of CLAUDE.md or the register; name it in rule), "new requirement" (something the spec does not ask for; report it only when a written rule needs it and name that rule in rule, otherwise leave it out: growth that no rule needs is refused by D15), or "cut" (code, a file, a test, an option or a document that can go, with the smaller version you ran). Every rework so far grew the code; a review that only adds requirements fails the owner's rules 15 and 16.
- Never print secrets, tokens or personal data in your answer; mask them.
- Your final answer is data for an orchestrator (the structured output).`

const SCHEMA = {
  type: 'object',
  properties: {
    lens: { type: 'string' },
    verdict: { type: 'string', enum: ['pass', 'pass-with-fixes', 'fail'] },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'nit'] },
      type: { type: 'string', enum: ['breaks', 'new requirement', 'cut'] },
      rule: { type: 'string', description: 'for breaks: the requirement or rule broken (R<n>, CLAUDE.md section, D-<n>); for new requirement: the written rule that needs it; for cut: what goes' },
      requirement: { type: 'string' },
      where: { type: 'string' },
      problem: { type: 'string' },
      proof: { type: 'string' },
      fix: { type: 'string' },
    }, required: ['severity', 'type', 'rule', 'where', 'problem', 'proof'] } },
    checked: { type: 'array', items: { type: 'string' } },
  },
  required: ['lens', 'verdict', 'findings', 'checked'],
}

const LIBRARY = {
  spec: 'LENS: spec conformance. Check every numbered requirement in the spec against the code and the evidence, one by one, and say for each whether it is met, with proof. Check the tests really test each requirement (a test that would pass even if the requirement were broken is a defect: name the change to the code or the document that the tests would not catch). Check the evidence files match what the code produces now. Check the simplify pass evidence against D15 and D16.',
  break: 'LENS: break it. Try hard to make the pocket violate its promises: secrets, personal data or machine-internal identifiers leaking into output or committed evidence (search the evidence files too), side effects on the machine or repository, processes left running, wrong numbers or counts, crashes on missing tools or files, odd inputs (spaces, unicode, empty values, very long values), flaky or order-dependent tests, injection through any input. Use real commands in your own scratch copies.',
  reproduce: 'LENS: reproduce. Independently re-run the pocket\'s tests and commands exactly as the builder says, compare your results with the committed evidence, and verify every number the builder reports in the report section and the evidence. Also re-run the inherited harness layer (PATH=/opt/node24/bin:$PATH node --test --test-reporter=spec scripts/test/*.test.mjs from the repository root) and confirm the claimed counts and that the failing set is the one the report names.',
  simplicity: 'LENS: simplicity (the owner\'s Diamond Rules 15 and 16: "simplicity first: minimum code, any overengineering shows at a glance"; "question every single big picture abstraction, and ruthlessly cut the number of branches and LOC by 2-4x. have extreme simplicity, strictly typed code, discriminated unions, and look up ai linting rules"). First question the big picture: does each file, script, subcommand, option, layer, wrapper, helper and document of the pocket need to exist, does it have two real users today or a measured reason in the register, could a standard tool or an existing file do its job? Then measure lines and branches (ESLint complexity per function for JavaScript, Ruff C901 for Python) and show a concrete smaller version: write it in a scratch copy of the pocket under your review folder, run the pocket\'s own tests on it, and report the before and after numbers; a finding without a cut you ran is only a suggestion. Check strict types (tsc --strict --checkJs on // @ts-check files, Ruff ANN for Python), states with variants as discriminated unions handled by one exhaustive switch or match, and the lint rules of CLAUDE.md D15 and D16 (complexity at most 10, depth at most 3). Look for AI fat-code patterns: over-defensive checks for states that cannot happen, try/catch that only rethrows or hides, comments that repeat the code, options nobody passes, single-use wrappers and helpers, duplicated logic across files, dead branches, logging nobody reads. Simplicity never removes protection: tests, safety and money checks, accessibility and designed states stay.',
  facts: 'LENS: fact check of the written document. Take every factual claim in the pocket\'s document (each table row, each answer, each number, each file:line citation, each command) and check it against the repository with real commands: does the cited line say what the row claims, does the path exist and hold what is described, are counts right, is each fate and kind defensible against the definitions the document gives, does every pocket id it names exist in plan/progress.csv and mean what the document says. Also look for what is missing: a top-level path, a template question, or a lightness item the document should have and does not. Report each wrong or unsupported claim with the command that shows it.',
}

const lenses = (p.lenses || ['spec', 'break', 'reproduce', 'simplicity']).map(k => ({ key: k, text: LIBRARY[k] }))
phase('Review')
const results = await parallel(lenses.map(l => () => agent(`${BASE}\n\n${l.text}`, { label: `review:${p.key}:${l.key}`, phase: 'Review', schema: SCHEMA })))
return { pocket: p.pocket, results }
