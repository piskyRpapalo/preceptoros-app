# APP TALK ONE R3 · accessible history candidate
Status: isolated branch atop PR #442; NOT integration-ready, NOT deployed.

Reuse the current history, evidence chip, existing voice reader and private profile fence. Project bounded correlation references only from existing server message fields; absent host-attested identity and authorization stay NO_DATA(host_attestation_not_projected). A receipt reference is not a verified receipt; a reported delivery state is not a reply. No invented event IDs, external agent registry, network endpoint, store or voice renderer.

The existing history is keyboard focusable; Up/Down/Home/End selects a row, and the existing local read button reads the selected row or latest reply. Do not autoscroll while focus is in history. Same metadata text is visible, available in data-talk-evidence, and included by the existing reader. No autoplay or new live region. Physical browser/screen reader/audibility remain NO_DATA.

Acceptance: node --test tests/talk_r3_projection.cjs tests/talk_r3_accessible.cjs; full canonical suite; align final served asset revisions and all pinned cache tests before review/integration; verify current actual APP/transport contract with ORC01. Positive authenticated identity projection requires explicit host-attested field semantics from transport; not inferred from labels or state. Resolve conflicting duplicate events and cursor gaps separately.
