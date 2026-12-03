# Tribe 4 — Original design system and five-tab shell

Source phase(s): **B** · Pockets: **1** · Supplemental prompts: EP-02

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-145 · Render five bottom navigation targets

`Phase B · Mobile shell and accessibility · Read and view · PB p.322–323 · AR p.416–417` · Status: **Planned**

- **Outcome:** Implement Home, Colleges, Tribes, Connections and Create, with Profile reached from header and auth-aware deep links.
- **Build scope:** Map public_route_manifest, client_settings, signed_flags and authority platform and app build to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to client.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: public_route_manifest, client_settings, signed_flags. Ownership key: platform and app build.
- **Race to handle:** One tab is gated or an old deep link arrives after navigation restoration.
- **Done when (real path):** No phantom tab appears, back paths remain predictable and previous released links resolve or explain state.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bundle bytes, startup, draw jank and crash/ANR per OS with the applicable limit: Android median initial budget and p95 by device tier. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: Android median initial budget and p95 by device tier. Measure bundle bytes, startup, draw jank and crash/ANR per OS. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for mobile shell and accessibility. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned client.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
