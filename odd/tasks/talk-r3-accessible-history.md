# APP TALK ONE R3 · accessible history candidate
Status: isolated branch atop PR #442; NOT integration-ready, NOT deployed.

Reuse the current history, evidence chip, existing voice reader and private profile fence. Project bounded correlation references only from existing server message fields; absent host-attested identity and authorization stay NO_DATA(host_attestation_not_projected). A receipt reference is not a verified receipt; a reported delivery state is not a reply. No invented event IDs, external agent registry, network endpoint, store or voice renderer.

The existing history is keyboard focusable; Up/Down/Home/End selects a row, and the existing local read button reads the selected row or latest reply. Do not autoscroll while focus is in history. Same metadata text is visible, available in data-talk-evidence, and included by the existing reader. No autoplay or new live region. Physical browser/screen reader/audibility remain NO_DATA.

Acceptance: node --test tests/talk_r3_projection.cjs tests/talk_r3_accessible.cjs; full canonical suite; align final served asset revisions and all pinned cache tests before review/integration; verify current actual APP/transport contract with ORC01. Positive authenticated identity projection requires explicit host-attested field semantics from transport; not inferred from labels or state. Resolve conflicting duplicate events and cursor gaps separately.

## R3.1 convergence (28NOV)
Sources: Superbot #310/#319/#314/#427/#368, ONLINE3 #396 and existing PrivateTalkBridge status/configure/send; #442 base. No extra surface or store. The visible primary/coordinator label is explicitly not verified; the existing Android route status separately reports history sync NO_DATA even after a measured model reply. A host reference with source talk-agent-sshsig, positive matching ledger n and message_id, auth_ref, bounded mission and sender/recipient, and valid earlier reply reference is displayed as reported, not independently verified. Physical test: on the same authorized rack thread verify two committed ORC turns and a second mission, identical event IDs/order/text on Beelink, Tank 3 and S110; keyboard selection/read/stop, TalkBack, reload/reconnect and duplicate/unauthorized refusal; no fallback silently sends or grants. APK v22 parity and actual mobile history transport remain NO_DATA. No deploy. Asset cache v254 and exact version pins aligned for CI.

Executor #444 @ f4a307c6 uses distinct 32-lowercase-hex mission_id and operation_id, not the human R3-TALK-01/02 test labels. Its isolated agent row projection is not wired into conversacion_comun.py yet. The owner history endpoint must receive those fields only from the trusted ledger/claim path; the UI never confers identity or authority.

## Main recovery (28NOV)
Source merge ff237703, delta against #442 443d47f8, applied to main 7b0f24b3. All 33 paths matched the previous base or were new. Use the existing DECLARED evidence vocabulary for the host reference (not independent attestation); old #445 CI failed the policy-vocabulary guard. No backend changes. Full exact-head CI and physical acceptance required; merge does not deploy.
