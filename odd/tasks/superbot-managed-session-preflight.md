# HITL · Superbot managed session preflight

The current Superbot contract delivers synchronously into a managed terminal. A mailbox only queues an operation; it does not prove delivery, ACK, or execution. Check the exact readable relay session in observe-only mode before evaluating or consuming a grant. Reject non-managed or unavailable sessions, and fail closed when the session evidence is unavailable. The existing post-claim unknown-outcome fence remains unchanged; no retry, consumer, new daemon, or new authority is introduced.

Regression cases cover mailbox, disconnected managed terminal, mismatched session, and denied read. Existing managed-terminal fixture remains the positive path. Actual CLI consumption and live owner Talk remain independently unverified.
