# T15-C1: event contract snapshot (beside manifest.json)

`manifest.json` (manifest_version 1) has no field for the event contracts, so they are recorded here at the cut's
source commit, `5b610b64b166ecfe7bf8f00d80831b4780e527b4`:

| File | sha256 |
|---|---|
| `docs/contracts/events.json` (the P1 event registry snapshot, the contract gate's baseline) | `sha256:17238ebd24f07139656de85412a8fdff98247050b46e0864ef6f2d8f3e44819e` |
| `docs/contracts/direct_access_allowlist.json` (P4) | `sha256:528e97b7ce4e936cedfbd0885f515c0033fd1249a7600830e20f42ab64b9ec94` |
| `docs/contracts/retirements.json` (P6, no entries) | `sha256:d27504af86e8e36930433b5856642923730587169ae72c85a74d8b42d4625b25` |

`gate.findings()` gave `[]` at the cut, and `platform_api.contract.gate()` gave `[]`.
