# Architecture verdict (E3, 2026-12-07, D-124)

The owner asked: "If our architecture is bad, just tell me. We will start from zero. If it is good, good."

## 1. The books' architecture is world-class. Adopt it unchanged.
Both frameworks (ED03, Claude-style feature packets, and V3, ChatGPT-style design units) agree on one design. It is the right design for money and for private media:
1. **One NestJS API, one worker, one PostgreSQL, media outside the API.**
   - One transaction can hold a payment, a seat and its follow-up work (ED03 p036).
   - No distributed coordination is needed until it is measured.
2. **PostgreSQL holds every business fact.** The patterns that make the platform trustworthy:
   - forced row-level security, with the actor bound through transaction-local `set_config` (V3 p006);
   - idempotency keys scoped by actor and operation, with a body hash (V3 p007);
   - a transactional outbox with SKIP LOCKED workers that re-read before acting (ED03 p029);
   - an append-only double-entry ledger in integer paise (ED03 p038);
   - append-only grant history.
3. **One access function decides every paid play** (ED03 p037, V3 p005):
   - it checks publication, safety holds, age and a current grant that covers the item;
   - it issues short-lived leases;
   - the client never decides.
4. **Media plane:** resumable direct upload to a private edge, then quarantine, then conversion into immutable renditions, then conditional publish, then token-checked delivery (ED03 p039, V3 p008).
5. **Live:** rent the transport (LiveKit), own the door: room-scoped, role-scoped, short-lived credentials (ED03 p040, V3 p009).
6. **Promise modelling:** work, edition, collection revision and placement; offer revision, quote, order line and source-bound grant (V3 p004). This is the reason one engine can serve classes, series and clubs without three copies of the payment bugs.
7. **Release discipline:**
   - one switch per product, plus per-action switches (view, sale, renewal, restore);
   - fail-closed gates;
   - recovery rehearsed before the first paid class (V3 p019, p970, p996).

This is the level of engineering used by serious payment and media platforms. Nothing is missing that the three products need.

## 2. Our current code is the wrong foundation for it. Start the engine from zero.

| Need in the books | Legacy Tribe 1–21 (FastAPI + MongoDB) | Verdict |
|---|---|---|
| Row-level security enforced by the database | MongoDB has no RLS. Isolation lives in app code. | Cannot meet the rule |
| Multi-row atomic money and seat facts, CHECK states, unique constraints | Mongo transactions exist, but no CHECK or FK constraints and no SKIP LOCKED | Weak for a ledger |
| NestJS + one worker, shared TypeScript contracts with the RN app | Python backend; contracts not shared | Wrong stack |
| The three products (classes, drama, club), payments, ledger, media plane | Not built (measured 2026-12: about 19.9k foundation lines, about 4.9k product lines, none of these) | Nothing to keep |

**Decision:**
- Build the engine from zero in this repository, exactly as the books specify.
- The legacy app is **frozen**:
  - git tag `legacy/tribe-21-final` (created in P001);
  - the 2 real Mongo accounts are never touched;
  - restorable with one documented command.
- Its specifications and lessons are kept as reference: safety policies, moderation states, Hindi copy, evidence discipline and test ideas.

## 3. Platform realities (honest; measured or support-stated)
1. **Preview:** this pod runs the legacy services under supervisor: FastAPI on :8001, CRA on :3000, Expo on :3001 from `/app/mobile`, MongoDB.
   - Node 24 is installed. PostgreSQL is not (measured).
   - Phase P001 is a non-destructive POC. It proves NestJS, the worker, PostgreSQL, the new Expo app, the media edge and FFmpeg in this pod. Only then does it switch the preview, with a tested rollback.
2. **Deployment:** Emergent cannot deploy NestJS or a separate worker (support, verbatim earlier). Emergent can build and publish the **Android app** (EAS: AAB and APK, Play Store flow).
   - Production API, worker and PostgreSQL will be hosted outside Emergent, near Mumbai: Supabase Mumbai, plus AWS ap-south-1 or Google Cloud Mumbai.
   - That is the owner's decision at the visit (`VISIT-LIST.md`). Until then everything runs in preview with test data.
3. **Paths:**
   - the RN app lives at `/app/mobile` because Emergent's Expo preview and Play publishing read that path. The books say `apps/mobile`; same role, different folder (D-125);
   - API `/app/apps/api`, worker `/app/apps/worker`;
   - shared packages `/app/packages/*`, migrations `/app/db/migrations`;
   - Next.js `/app/apps/web` is deferred (the owner said Android only, D-126).
4. **Outside providers** (identity issuer, video service, live rooms, payment provider, Google Play Billing):
   - every one is built behind an adapter, with a test double first, exactly as the books instruct;
   - real accounts are owner items prepared as ready-to-sign sheets, never faked as real.

## 4. Target architecture (what will exist after P100)
```
Android app (Expo RN, /app/mobile)  ──metadata──▶  NestJS API (/app/apps/api)  ──▶  PostgreSQL (RLS forced, ledger, outbox)
        │                                              │  issues short leases                ▲
        │  bytes (resumable)                           ▼                                     │ re-read
        └────────────────────────────▶  Private media edge (upload + token-checked delivery)  Worker (/app/apps/worker)
                                                                                     ├─▶ inspection, transcode, captions
                                                                                     ├─▶ payment adapters (sandbox), payouts
                                                                                     └─▶ live-room adapter (LiveKit), notices
```
- **Quality bars:** each is a numeric Q-block in the phase specs; each is measured, never claimed:
  - zero cross-account reads;
  - zero duplicate debits;
  - zero paid grants without verified evidence;
  - first screen p95 under 1.5 s on a mid-range Android over 4G;
  - start-up and stall rates computed from attempted plays.
