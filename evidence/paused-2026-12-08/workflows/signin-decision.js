// plan/maps citations in this file refer to the tree at bab9f46; D-178 removed the maps later.
export const meta = {
  name: 'signin-decision',
  description: 'Turn the owner\'s sign-in answer (mobile number + PIN, forgot PIN, OTP pipeline now, real SMS before launch) into a checked decision',
  whenToUse: 'The owner answered OA-07; research the guide, books and standards, design the smallest safe sign-in, attack it from three sides, and write the register, conflict, owner-action and plan text',
  phases: [
    { title: 'Research', detail: 'guide and books; security standards; India SMS rules and providers' },
    { title: 'Design', detail: 'one design and the record texts' },
    { title: 'Attack', detail: 'security, compliance and simplicity skeptics' },
    { title: 'Final', detail: 'fold the verdicts into the final texts' },
  ],
}

const REPO = '/home/user/tribe-2-dec'
const S = '<scratch>/scratchpad/signin'
const OWNER = `The owner's answer to OA-07, verbatim (8 Dec 2026, Hinglish): "Login bas mobile number pin banao forget pin. Otp launch se phle lagayenge pipeline bna lena". Meaning: sign-in is only a mobile number plus a PIN the user sets; there is a "forgot PIN" flow; OTP by SMS is switched on before launch; build its pipeline now. The owner's answer to OA-08 (hosting steps instead of the Deploy button), verbatim: "Baad me dekhte" (we will see later): it stays open.`
const COMMON = `CONTEXT
- Project: Tribe, an Android-first social app for India (Kotlin/Compose app, NestJS + PostgreSQL with forced row-level security, DigitalOcean Bangalore). Repository ${REPO}, branch tribe. READ-ONLY for you: never edit, add, delete, check out or commit anything there or in any git worktree. Put scratch files only under ${S}/.
- Rules: ${REPO}/CLAUDE.md (read sections 1, 2, 3, 4, 5, 7 and 8; the owner-only list is in section 8: creating accounts, spending money, legal text; D1 supplier rules; units that touch sign-in need the owner restatement and an independent review). Decisions: ${REPO}/plan/02-decision-register.md (read D-154 to D-190; D-185, "Sign-in with a Google ID token", is what the owner's answer replaces; D-179 says the first build's engine is reference only; D-186 to D-190 cover suppliers, drafts, services and hosting). Conflicts: ${REPO}/plan/conflicts.md. Owner actions: ${REPO}/OWNER-ACTIONS.md (OA-07 and OA-08). Ledger: ${REPO}/plan/progress.csv (id,phase,title,status,commit,evidence).
- The build guide: ${REPO}/memory/product/TRIBE-BUILD-GUIDE/ (START-HERE.md, GUIDE.md, phases/P0xx.md). The books: ${REPO}/docs/books/README.md lists them; read pages with pdftotext -f N -l M <pdf> -. Deep-read maps (untracked, written earlier this session): ${REPO}/plan/maps/ (README.md is the index; books/C-A.md covers sign-in and age).
- ${OWNER}
- Never print secrets, tokens, personal data or environment values. Cite every claim: a file:line, a book page, or a URL with the exact words you rely on. Label each number measured, inferred or guessed.
- Your final answer is data for an orchestrator.`

const RESEARCH = [
  { key: 'guide', text: `TASK: what the guide, the books, CLAUDE.md and the register already say about sign-in, sessions, account creation, the 18+ age decision, phone numbers, recovery and OTP. Find every place (phase files, GUIDE.md parts, book pages through the maps and then the exact pages) with its exact words. List which ledger rows (plan/progress.csv ids and titles) are about sign-in, sessions, OTP, account recovery or age, and for each say whether the owner's answer changes it and how. List every statement that conflicts with the owner's answer (for plan/conflicts.md: the owner's decision wins, CLAUDE.md section 1). Also read the first build's sign-in code (apps/api/src/auth.ts, apps/issuer/, db/migrations/0005*, config) as reference only (D-179): which lessons and protections (one-time values, session handling, age claim) carry over to a phone-and-PIN design.` },
  { key: 'security', text: `TASK: current standards for signing in with a phone number and a user-set PIN, with a forgot-PIN flow by SMS OTP. Use the web (load WebSearch and WebFetch with ToolSearch if needed) and quote the exact current text: NIST SP 800-63B (current revision: memorized secrets or passwords, minimum length, blocklists, throttling and rate limiting of failed attempts, OTP by SMS as a restricted authenticator, account recovery), OWASP ASVS (current version: authentication and session requirements), OWASP cheat sheets (Authentication, Password Storage with argon2id parameters, Forgot Password, Credential Stuffing Prevention, Session Management). Then answer for this design: the PIN length (4 or 6 digits) with the risk math under per-number, per-device and per-IP limits and PIN spraying across many numbers; a blocklist of easy PINs; how failed attempts are throttled without letting an attacker lock a victim out; how sign-up and forgot-PIN avoid telling an attacker which numbers have accounts; session tokens (rotation, revocation on PIN change); what forgot-PIN must do (OTP, then a new PIN, then every other session ends); SIM swap and recycled Indian numbers; SMS pumping (toll fraud) and OTP bombing defences; OTP length, lifetime, attempts and resend limits. Give the smallest set of protections that the standards require, each with its source.` },
  { key: 'india', text: `TASK: what sending OTP SMS in India requires, and the provider options, as of December 2026. Use the web (load WebSearch and WebFetch with ToolSearch if needed) and quote exact current text with dates: TRAI's TCCCPR rules and DLT registration (principal entity registration, sender ID or header, content template approval, OTP as a service-implicit or transactional category, URL and callback whitelisting rules of 2024-2025, timelines and who must do it); what the app builder versus the business owner must do; the cost per OTP SMS in India for the main providers (MSG91, Gupshup, Twilio Verify, Firebase Phone Authentication, Exotel, and WhatsApp authentication templates as an alternative), whether each handles DLT for you, and its Android SDK or API shape. On the app side: Android's SMS Retriever API and SMS User Consent API (auto-reading the OTP without the READ_SMS permission; Google Play's SMS permission policy). On data protection: India's Digital Personal Data Protection Act 2023 and the DPDP Rules (notified 2025): what a phone-number sign-up needs (notice, consent, purpose, retention), and what is legal text that only the owner may approve. Mark each supplier against CLAUDE.md D1 (read it).` },
]

const RSCHEMA = { type: 'object', properties: { findings: { type: 'string', description: 'the full findings, with citations' }, conflicts: { type: 'array', items: { type: 'string' } }, ledger_rows: { type: 'array', items: { type: 'string' } } }, required: ['findings'] }

phase('Research')
const research = await parallel(RESEARCH.map(r => () => agent(`${COMMON}\n\n${r.text}`, { label: `research:${r.key}`, phase: 'Research', schema: RSCHEMA })))
const notes = RESEARCH.map((r, i) => `=== ${r.key} ===\n${research[i] ? JSON.stringify(research[i]) : '(this researcher returned nothing)'}`).join('\n\n')

const DSCHEMA = {
  type: 'object',
  properties: {
    design: { type: 'string', description: 'the sign-in design: flows (sign-up, sign-in, forgot PIN, PIN change, sign-out), the OTP pipeline and its switch, data (tables, columns), endpoints, limits and numbers, what the Android app does, and what is built now versus before launch' },
    register_entry: { type: 'string', description: 'one new register entry in the exact format of plan/02-decision-register.md (## D-NEW · title; Status, Evidence, Options, Choice, Reason, Undo), superseding D-185, quoting the owner verbatim' },
    d185_status_line: { type: 'string', description: 'the replacement Status line for D-185' },
    conflicts_rows: { type: 'array', items: { type: 'string' }, description: 'new rows for plan/conflicts.md in its 5-column format: | C-NEW | Sources | What each says | Winner and why | Decision |' },
    owner_actions: { type: 'string', description: 'the new text for OA-07 (answered) and OA-08 (deferred by the owner), and any new owner-only action the design needs before launch (accounts, money, DLT registration, legal text), each with Needed by' },
    ledger_changes: { type: 'array', items: { type: 'string' } },
    claude_md_changes: { type: 'array', items: { type: 'string' }, description: 'exact old and new text, or empty' },
    owner_questions: { type: 'array', items: { type: 'string' }, description: 'only questions that are owner-only by CLAUDE.md section 8; usually empty' },
  },
  required: ['design', 'register_entry', 'd185_status_line', 'conflicts_rows', 'owner_actions', 'ledger_changes', 'claude_md_changes', 'owner_questions'],
}

const designPrompt = (extra) => `${COMMON}

TASK: design Tribe's sign-in from the owner's answer, and write the record texts. The research notes of three researchers follow. Rules for the design:
- The owner's words decide what users see: mobile number plus a PIN the user sets, and forgot PIN. Do not add Google, passwords or anything the owner did not ask for.
- The OTP pipeline is built now (one sender interface, one test sender for development and tests that never sends a real SMS, the real provider plugged in before launch); production must refuse to start without a real sender configured (fail closed). Forgot PIN uses the OTP pipeline. Say exactly what is on before launch and what is switched on at launch (for example number verification by OTP at sign-up).
- Simplicity (CLAUDE.md D15 and D16, the owner's rules 15 and 16): the fewest tables, endpoints, states and options that meet the owner's words and the protections the standards require. Every protection names its source. States with variants are discriminated unions.
- Keep the 18+ age decision where the books and the register put it (A03; "unknown is never adult").
- Choosing an SMS supplier, creating its account, DLT registration and paying are owner actions before launch; write them as ready-to-sign owner actions with Needed by, and do not choose a paid supplier now unless the research shows one is needed to build the pipeline.
- The register entry quotes the owner's words verbatim, supersedes D-185, and follows the register's format exactly.
${extra}

RESEARCH NOTES
${notes}`

phase('Design')
const draft = await agent(designPrompt(''), { label: 'design', phase: 'Design', schema: DSCHEMA })

const ATTACK = [
  { key: 'security', text: 'LENS: security. Try to break the design: brute-forcing or spraying PINs across many numbers, locking a victim out, learning which numbers have accounts (sign-up, sign-in and forgot-PIN responses and timing), SMS pumping and OTP bombing that cost money, OTP guessing and replay, SIM swap and recycled numbers, session theft and sessions that survive a PIN reset, PIN storage, logs that hold phone numbers or OTPs, the test sender reachable in production. For each hole: the attack, the standard that requires a defence (quote it), and the smallest fix.' },
  { key: 'compliance', text: 'LENS: India compliance and store policy. Check the design and the owner actions against TRAI DLT rules for OTP SMS, the DPDP Act 2023 and its 2025 Rules (notice, consent, retention, deletion, breach duties), Google Play policy on SMS permissions and the SMS Retriever API, and CLAUDE.md section 8 (owner-only: accounts, money, legal text). Name each gap with its source and the smallest fix; say which items are owner-only.' },
  { key: 'simplicity', text: 'LENS: simplicity (the owner\'s rules 15 and 16: "simplicity first: minimum code, any overengineering shows at a glance"; "question every single big picture abstraction, and ruthlessly cut the number of branches and LOC by 2-4x"). Question every table, endpoint, state, option, limit and owner action in the design: does each have a requirement from the owner\'s words or a cited standard? Propose cuts that keep every protection the standards require, and say what each cut removes.' },
]
const VSCHEMA = { type: 'object', properties: { verdict: { type: 'string', enum: ['sound', 'sound-with-fixes', 'unsound'] }, issues: { type: 'array', items: { type: 'object', properties: { issue: { type: 'string' }, source: { type: 'string' }, fix: { type: 'string' }, type: { type: 'string', enum: ['breaks', 'new requirement', 'cut'] } }, required: ['issue', 'source', 'fix', 'type'] } } }, required: ['verdict', 'issues'] }

phase('Attack')
const attacks = await parallel(ATTACK.map(a => () => agent(`${COMMON}\n\n${a.text}\n\nTHE DESIGN AND ITS RECORD TEXTS:\n${JSON.stringify(draft)}`, { label: `attack:${a.key}`, phase: 'Attack', schema: VSCHEMA })))
const verdicts = ATTACK.map((a, i) => `=== ${a.key} ===\n${attacks[i] ? JSON.stringify(attacks[i]) : '(no answer)'}`).join('\n\n')

phase('Final')
const final = await agent(designPrompt(`
THE FIRST DRAFT (yours to revise):
${JSON.stringify(draft)}

THREE SKEPTICS ATTACKED IT. Accept an issue typed "breaks" when its source holds; accept a "new requirement" only when the cited rule or standard really requires it (quote it), else refuse it as not needed (D15); accept a "cut" when it keeps every required protection. In the register entry's Evidence or Reason, say briefly which attacks changed the design.
${verdicts}`), { label: 'final', phase: 'Final', schema: DSCHEMA })
return { research_ok: research.filter(Boolean).length, draft_ok: !!draft, verdicts: attacks.map(a => a && a.verdict), final }
