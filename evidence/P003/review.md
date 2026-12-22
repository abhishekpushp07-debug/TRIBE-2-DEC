# P003 · PostgreSQL 18 checkpoint

The Codex review found two integration gaps. A.U now looks beside the shared
data directory when PGAPP_ENV is absent. Moving the path tests to the top level
of scripts/test puts them in the normal harness. Their first red run used the
earlier location under scripts/test/pg.

The database run uses a disposable PostgreSQL 18.7 container with the bootstrap
roles, Node 24 and an explicit data directory and port. It includes the built
API from P002-A.E. Only the local PostgreSQL user runs the administrative clients
through runuser. The Cloud host lacks this user and sudo. The path tests exercise
the default linked checkout and both overrides with marker files and a simulated
client launcher. Hosted PostgreSQL, native host bootstrap and production rollout
remain unverified.

The mutation list covers the launcher, configuration and report arguments. The
real database suite exercises the rehearsal and its deliberately broken rollback.
P003 retains the current worker role pending its retirement in the separate unit.

The combined run at the P003 changes and P002-A.E controller from 31be412
saved the unmodified output in integration.jsonl and exited 0. The project
reporter records test events without copying SQL plans or fixture identifiers.

```sh
node --test --test-reporter=./scripts/suite-events.mjs --test-concurrency=1 --test-timeout=120000 apps/api/dist/test/*.test.js db/test/*.test.mjs
```
