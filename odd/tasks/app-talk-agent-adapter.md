# HITL · Isolated signed Talk adapter

`talk_agente.Talk.execute` takes a principal chosen by the host, an exact canonical operation, its SSHSIG signature, and a task grant. The host supplies the enrolled cards and linked accounts, trust anchors, conditions, and store location. The adapter checks the principal, verifies the signed operation and its scope, then consumes the grant in the existing grant journal. This slice has no HTTP or MCP entry point.

The write path appends to `orquesta` in the existing `eventos.db`. Its storage ACK carries the ledger event ID, sender, recipient, operation ID, mission, optional reply event ID, source, and the write grant claim reference. The owner projection exposes those same fields. The message and its ACK record an append. A reply is a separate event from the recipient.

A read grant is specific to the caller, the peer, the mission, and the signed cursor or recovery request. An operation ID is unique per sender across missions. A replay is refused even with a fresh grant. If a grant was consumed and the append was unconfirmed, a freshly granted read can recover that sender's committed event by operation ID and exact signed task digest. Until the event can be located, the outcome stays unknown. A newly authorized retry can reuse the original operation ID without causing a second append.

## Transport prerequisite

The installed tunnel client's channel-qualified bindings select a local target. Its stdio binding shares one connection per channel, and the documented ChatGPT connector operations use `main`. The existing Web route needs a provider-enforced, host-verifiable binding for both callers before the adapter can be attached. Provider cross-caller verification remains `NO_DATA`. Local tests use independently generated keys, grants, and temporary instances of the existing stores.
