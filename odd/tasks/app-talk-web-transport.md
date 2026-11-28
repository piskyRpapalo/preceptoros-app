# HITL · Authenticated Web access to Talk

The Web transport currently gives the APP no verified caller identity. A connector role, an MCP client name, or a trace identifier cannot identify an agent. The existing Talk status projection reports service health. Web message reads, writes, and delivery receipts are `NO_DATA(unverified_stdio_principal)`.

`conversacion_comun.py` projects the existing `orquesta` thread from `canales.py`. Keep external routes unavailable until an authenticated request can reach that thread. The owner HTTP routes retain their current access rules.

## Prerequisite for implementation

The connector owner must bind the two callers independently on the existing tunnel. The APP needs a host-verifiable binding from each request to its linked agent card and key. Provision both accounts through the existing SSHSIG trust chain. Each caller must be able to sign the exact request with its own key. Issue separate, bounded, exact-task `talk.read` and `talk.write` grants. Verify one request from each caller and a cross-signature denial before enabling a Web route.

## Acceptance for the transport slice

- Run `agentes_contrato.evaluate_authorization` against host trust and the exact operation. Check revocation and consume the eligible grant via `grant_journal.claim_grant` before any read or write. Scope reads to messages addressed to or sent by the authenticated agent.
- Bind the sender, recipient, mission, operation ID, and reply reference to the signed operation. Derive the stored sender from the verified identity. Validate a reply against the referenced event, participants, and mission. Use the existing ledger event reference as the canonical message ID.
- Return a storage ACK only after the append commits. A retry must resolve to the same event or return a replay rejection without appending a second row. Preserve provenance from verified request data. If grant consumption succeeds and the storage result is uncertain, return an explicit unknown outcome and reconcile against the ledger.
- With both callers independently operated, send a message and a correlated reply, then read both back from the same `orquesta` history after reopening it. Check duplicate submission, swapped signers, revoked grants, and missing grants for each operation. A storage ACK records the append. A reply requires its own committed event.

The contract test uses two temporary SSHSIG identities to exercise distinct signers, scope, and revocation. Live round trip, persisted Web reply, and Web ACKs require the connector prerequisite above.
