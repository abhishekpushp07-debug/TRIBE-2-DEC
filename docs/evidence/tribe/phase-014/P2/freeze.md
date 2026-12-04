# Tribe 14 P2 · CS-167 freeze (before the edits)

Base: T14 P1 `e6b3474`, accepted under D-49.

## Scope
- REQ-21..REQ-26 and JRN-18..JRN-23: poison messages.
- Paths: REQ-32/33 only:
  - `backend/modules/platform_events/`
  - tests under `backend/tests/`
  - the D-49 `finally` fix in `backend/e1_tests/test_tscheck_t13_jrn2_pause_resume.py`
  - this evidence folder
- Not in scope: any UI, any route, and any identity response. `modules/platform_probe/outbox.py` is not touched.

## Fixed before the edits
- `routes_digest` is `sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed`.
- `contract.gate()` has 0 findings, and the OpenAPI copies match.
- Delivery rules carried over unchanged:
  - claim-before-send;
  - an ambiguous result becomes `outcome_unknown` and is never resent (REQ-12);
  - the restriction watermark (REQ-17), schema refusal (REQ-18) and the final-receipt rule (REQ-20);
  - the D-46 preview send budget, on preview only.
- An idle worker makes 0 writes (the T13 JRN-8 check).
- Bulk runs use the fake provider only.

## D-49 rule
Any test that pauses the shared preview workers resumes them in `finally`. The preview pause state is read at the end
of every run.
