# Migration rehearsal: OK

| step | schema diff lines | row counts |
|---|---|---|
| up all | 0 | _spine_probe.accounts=0, _spine_probe.effects=0, _spine_probe.events=0, _spine_probe.notes=0, app.audit_log=0, app.idempotency_keys=0, app.outbox_events=0, app.provider_inbox=0, app.session_epochs=0, platform.jobs=0, platform.worker_heartbeats=0 |
| down 9003_command_probe + up with seeded rows | 0 | _spine_probe.accounts=2, _spine_probe.effects=0, _spine_probe.events=0, _spine_probe.notes=4, app.audit_log=0, app.idempotency_keys=0, app.outbox_events=0, app.provider_inbox=0, app.session_epochs=0, platform.jobs=1, platform.worker_heartbeats=0 |
| down all | 0 | (none) |
| up all again | 0 | _spine_probe.accounts=0, _spine_probe.effects=0, _spine_probe.events=0, _spine_probe.notes=0, app.audit_log=0, app.idempotency_keys=0, app.outbox_events=0, app.provider_inbox=0, app.session_epochs=0, platform.jobs=0, platform.worker_heartbeats=0 |
