# P001-A.H · Preview routing: retired

The guide's pocket H, "Preview routing" (memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:40-47): prove that `/api/*` on the Emergent preview URL reaches NestJS, through a shim at `backend/server.py` that runs `pg-bootstrap.sh` and the migrations, then starts and supervises NestJS and the worker.
Retired by D-195 (plan/02-decision-register.md:698, :709, :713): no preview pod and no shim (D-190, register :616, :624); P001 deploys nothing (P001.md:11); a public URL is owner-only (CLAUDE.md:385); hosting waits for OA-08 (OWNER-ACTIONS.md:16), which D-198 has decided since: the owner follows its ready-to-sign steps before the first deploy (OWNER-ACTIONS.md:16 at 8bf9486).
Lines are cited at 479408d; "register" is plan/02-decision-register.md, and PNNN.md is memory/product/TRIBE-BUILD-GUIDE/phases/PNNN.md.

## Requirements

- **R1.** How `/api` reaches the API: P001-A.V records it (P001.md:76-77), prefix handling included, since the path P002-A.E builds depends on it (P002.md:26) [inferred from R3's last fact]; P002-A.Y (P002.md:46) checks it first on a live server, at the first deploy, after OA-08 (D-195, register :710); since D-198, once the owner has followed OA-08's steps (register :719 at 8bf9486).
- **R2.** The shim's jobs: PostgreSQL comes back by P001-A.E's command in the session (P001.md:37) and is the managed database on DigitalOcean (D-190, register :622); a PRE_DEPLOY job runs the migrations as `owner_migrator` (register :621); one API process leaves no child to start or guard (D-181, register :447; CLAUDE.md:226); restart and crash recovery are V's to record (P001.md:78-79); the shim fallback, P002-A.R, is retired (register :624).
- **R3.** Facts handed to V (documented: DigitalOcean, "Reference for App Specification", https://docs.digitalocean.com/products/app-platform/reference/app-spec/, read 9 Dec 2026, page last verified 5 Nov 2026; raw output in evidence/P001-A.H/sources.txt):
  - a service's `http_port` defaults to 8080, and a `PORT` variable with its value is added when none is set;
  - a component's `routes`, with their `path` and `preserve_path_prefix`, are marked deprecated; `ingress.rules[]`, with `match.path.prefix` and `component.name`, is not;
  - by default the matched prefix is trimmed: with `/api`, a request for `/api/list` arrives as `/list`; `preserve_path_prefix: true` on the rule's `component` keeps `/api/list`.
