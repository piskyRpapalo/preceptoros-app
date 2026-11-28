# HITL · Prepare the signed Talk ingress

`Talk.execute_from_ingress` takes a request-bound verifier supplied by the host. The verifier must establish an independent caller identity and return the linked agent ID and key fingerprint. The host compares that fingerprint with the private enrollment. The existing signed adapter then verifies the agent card, SSHSIG operation, exact task grant, revocation and grant claim. No Web or HTTP route is registered by this slice.

The isolated Web MCP probe uses keyed references to measure correlation in `openai/session` and `openai/subject`. The current stdio envelope carries no trusted provenance for those fields. The probe has no path to the verifier or to Talk.

The adapter requires the existing ledger before claiming a grant. An absent or uninitialized ledger returns an explicit error. A failed append after claim preserves the uncertain outcome. A newly granted recovery read reconciles the exact signed task to its committed event and write-specific journal claim. Replaying an already committed write cannot append a new event.

For live activation, the existing connector needs independent bindings for both callers that an APP verifier can validate. Demonstrate reciprocal denial with the other caller's binding and exact grant before registering a Talk route.
