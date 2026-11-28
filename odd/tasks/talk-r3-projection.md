# APP TALK ONE R3 — Talk projection: ledger-row deduplication

Status: isolated implementation, pending review and full CI; not deployed.
Source: existing `interface/conversacion.js` and `preceptoros.multipreceptor/1` projection. A repeated ledger number inside one response was rendered twice because the DOM check ran before insertion.

## Slice
Deduplicate by ledger number within the same response, preserving distinct messages with identical text. Existing owner profile fence, storage, transport and authorization are unchanged. Align the asset version in app.html and sw.js; version.py already includes the asset. The current source size cap is preserved.

## Acceptance
Run `node --test tests/talk_r3_projection.cjs` and the canonical repository gate. Four synthetic cases: duplicate ledger number, distinct equal text, refresh with later message, personal-profile denial. Baseline reproduction: [1,1,2]; isolated candidate [1,2]. Isolated JS fixture emulation: 4/4; actual Node runner, full CI, browser E2E and physical reader: NO_DATA until measured.

## Limits
This slice does not authenticate Web agents, implement message delivery, resolve conflicting payloads for one ledger number, or close cursor gaps. Existing text-based draft suppression is a separate correlation issue. No new storage or UI surface. No authority or deployment granted by this document.
