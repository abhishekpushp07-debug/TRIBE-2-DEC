# Tribe 8 P0 · Integrations status is CLI-only (root ruling) [observed 2026-12-03 UTC]

- **Route removed:** `GET /api/v1/integrations/status` no longer exists and now returns 404. Its line is gone from `added_routes.py`.
- **Command instead:** operators run `python -m modules.integrations.ops status`, which prints every provider's effective state as JSON.
  - The state is one of enabled, disabled, degraded or blocked with a reason.
  - It contains no credential values.
- **Tests:** the integrations tests now assert that the route returns 404 and read state through `state.status()`. `modules/integrations/tests` plus `tests/harness` gave 54 passed.
- **When it returns:** a route for this comes back only behind operator accounts.
