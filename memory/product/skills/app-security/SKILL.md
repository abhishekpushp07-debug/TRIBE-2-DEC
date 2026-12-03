---
name: app-security
description: Use when designing or reviewing Tribe's auth, permissions, uploads, DMs, moderation, config or dependencies (FastAPI + MongoDB + Expo + React), and before each phase sign-off.
---

# App security for Tribe

Source: trailofbits/skills (insecure-defaults, sharp-edges, differential-review, variant-analysis, supply-chain-risk-auditor,
static-analysis/semgrep, modern-python security-setup, firebase-apk-scanner). No source covers FastAPI, Mongo, Expo,
uploads, rate limits or NoSQL injection directly; those items are marked [general].
A full security audit is a separate step, run only when the user asks.

## 1. Checklist (every phase that touches the area)
**Secrets and config**
- No fallback secrets: `os.environ["JWT_SECRET"]` so the app crashes when it's missing. Never `.get("X", "dev")`. Same for the Mongo URL and API keys.
- No seeded admin or moderator with a known password in production. Test credentials live only in `/app/memory/test_credentials.md`.
- Validate settings at startup and reject dangerous combinations, such as a token lifetime <= 0.
- Debug off in production; no stack traces or driver errors in API responses; generic user-facing errors.

**Auth and sessions**
- Pin the JWT algorithm server-side; never trust the header's `alg`.
- Reject zero or negative lifetimes for access tokens, OTPs and college-email verification links. Make OTPs and links single-use.
- Hash passwords with bcrypt or argon2, never MD5/SHA1.
- Auth, verification and moderation switches fail closed (default = enforced).
- Never swallow a failed check silently, such as an email-domain verification error.
- Tokens go in SecureStore on native and never in logs. Rotate refresh tokens. [general]

**Authorization (IDOR), the biggest risk in a social app**
- Every read or write checks: is this user allowed to see or change this object?
  - Edit/delete post or comment: author only (or moderator).
  - DM thread: participants only.
  - Club admin actions: club admins only.
  - Reports queue: moderators only.
  - Private or college-only content: same college only.
- Respect blocks: a blocked user can't see the blocker's profile, posts or DMs, or message them.
- After any authorization bug, hunt the same missing check in every sibling route (variant analysis).

**Input**
- Pydantic models with explicit types on every body and query. Reject `dict` or `$`-prefixed values in query fields (NoSQL injection). [general]
- Cap lengths (post, comment, bio, DM) and page sizes server-side. [general]
- Removing or loosening validation needs a stated reason and a replacement.

**Uploads** [general except storage]
- Check type by magic bytes, enforce a size cap, re-encode images, strip EXIF/GPS, use random object names.
- Storage isn't public-write. Serve through the backend or signed URLs as the object-storage integration specifies.

**Abuse**
- Rate limit login, OTP, signup, post, comment, DM, report and follow. Report + block + mute exist before launch. [general]
- CORS: an explicit origin list; never `*` with credentials.

**Privacy**
- Never log tokens, passwords, emails, phone numbers or DM content. Mask PII in debug output (lean-context `mask`).
- Return the minimum fields: no email or phone in public profile payloads unless the user opted in.

**Dependencies**
- Lockfiles committed. Run `pip-audit` (backend) and `npm audit` / `yarn audit` (apps) before release; flag install scripts and abandoned packages.
- Add new dependencies only with a reason; prefer SDK-matched Expo installs.

## 2. Diff review procedure (for risky changes: auth, permissions, uploads, DMs, moderation)
1. Classify by risk, not size. Auth, crypto, removed validation and external calls are HIGH; new public endpoints are MEDIUM.
2. Read the touched modules for context before the diff.
3. List the changed files; look for removed checks (`Depends(`, owner/role checks, validators).
4. Ask for each endpoint: who can call it now? Did a check move to the caller?
5. Check that tests cover the change; missing tests raise severity.
6. Count callers (blast radius) for HIGH items.
7. Adversarial pass on HIGH items: attacker, concrete exploit steps, how easy it is.
8. Report findings with file:line and severity; run a variant hunt for each finding.

## 3. When
- Phase spec: list the permission matrix (role x action) as acceptance criteria.
- Builder: follow §1 for touched areas; report which items were verified and how.
- Tester: include IDOR attempts (user A touching B's post or DM) and blocked-user checks in backend tests.
- Before launch: dependency audit, config/secrets sweep, rate-limit check. A full audit only on request.
