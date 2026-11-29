# Joyero · APP visual identity

Status: owner-approved direction, implementation iterating. This is the APP projection of the Joyero, not a replacement for Atlas or the WEB design system. Source: owner screenshots and decisions in private Mesa #62, ORC02 design rounds 01–13; APP PRs #474–#485. Source implementation: `interface/app.css`, `interface/app.html`, `interface/talk_crab_canvas.js`.

## Visual grammar
- Six primary tabs: Talk, Operations Data, Lab, My node, Open World, Settings. English primary labels; existing language capabilities retained.
- One compact action/category rail per panel; All leftmost when applicable, selection green. Real orchestrator identity right in Talk; never a fabricated name.
- Reuse existing data-filter chips, data-row heads, native details and their handlers. No duplicate visual category headings; descriptive content and evidence remain available. Settings and My node default to All; hidden restricted sections remain hidden. Every panel opens with closed native disclosures, and All/category selection closes the current disclosures. Only deliberate section or action activation opens the target; existing consent and draft data remain unchanged.
- Tokens: 44 CSS px minimum touch target, 8 px control radius, 15 px compact icons, 4 px rail gap, 8 px row gap; scalable type (.86rem row, .78rem secondary). Wrap rather than shrink hit targets or clip names.
- Night: ground #120c31, paper #20153d, ink #f5efff, secondary #d0c4e9, border #675188, accent #b98aff, selected violet #3b235e, green #8ce0b3 / #244537. Day candidate: ground #f2edf9, paper #fdfaff, ink #29203b, secondary #554664, border #a995c0, accent #67419a, green #216843 / #deefe4. Day requires owner visual review.
- Do not use color alone to indicate selected, failed, paused or authorized state. Native semantics and visible labels, focus and forced-colors are mandatory.
- Motion: subtle 140 ms transition, selected primary icon lift/scale only; honor device and APP reduced-motion. No gratuitous loops.

## Crab and composer
The WEB source-pinned crab body is canonical. APP adapter is the only place for APP-specific gestures. Preserve marine lane, 44px triangle send, original click greeting, bounded curiosity/dance/settle and real processing walk. A local gesture never implies an AI reply or authorization. Explicit preview remains simulated. Future listening, speaking and authorization gestures must consume existing ACHO/engine evidence, share state across visual/audio/machine, and be independently witnessed; do not start speech, microphone or network from a gesture.

## Boundaries and next gates
- WEB cinematic mode deferred by owner until APP identity is complete. My node categories use existing identity, admission, Companion, building and heartbeat controls; future territory and policy work uses local documents until contracts are connected.
- Search and comprehensive voice operation require inventory of existing C/ACHO capabilities, source and authorization contracts before building. No duplicate search index or voice router.
- Validate at 390/420/780 CSS px plus actual Beelink viewport; light/dark, larger text, keyboard, screen reader, forced colors, reduced motion. Verify no page overflow, focus order, 44px targets, no hidden consent or error, unchanged canonical crab blob and single composer. Record screenshots, actual served fingerprint, exact-head CI and witness.
- Known gate: #485 candidate CI run 46213863873 failed 0/5. Includes asset pins, guardrails, public control catalog, Talk and accessibility tests; Android cache step also failed. Do not weaken oracles or infer runtime success from source checks or merge. Browser/AT/live voice evidence: NO_DATA(not_run).
- Owner retains decisions and signatures. Merge for visual review does not establish release readiness.

## Final polish · round 15
- Find and help reuses the audited ACHO control catalogue; local names only, no private content, remote documents or model search. Results navigate to panels, never activate a control. Contextual help reuses the existing panel help, history uses the existing Talk thread, version uses Settings/About.
- Pending marker is sourced from the existing task projection (positive observed needs/blocks only); absence of marker is not a verified zero. Unknown status remains in Talk details. Model identity still comes from the existing runtime evidence; no inferred name.
- Crab adapter now reads the existing ACHO voice state for listening, speaking and authorization-wait poses; no new semantic state or permission is created. Voice and gesture parity remains pending independent measurement. Federated search and real cross-device admission notification remain candidates. WEB unchanged. Verify keyboard, touch, 390/420/780, day/night and forced colors before release.
