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


## Open World — Beauty Master 01 · approved visual direction (2026-11-29)

Beauty is the custodian of this existing Joyero, not a second visual system. The APP identity remains closed to redesign. Open World is an underwater civilization, a single continuous hexagonal 2.5D world with the original ACHO crab, two independent joysticks and existing camera rotation, tilt and zoom. Geometry, terrain, rendering, LOD, multiplayer, combat and simulation belong to Codex CLI and its specialist integrations. Illustrations are composition references, not runtime terrain or evidence of live entities. No new graphic engine.

### Composition contract
- Top: Tutorial, Chat, Audio, Events, Settings; five compact controls only. Bottom: left Camera joystick, one horizontal row Interact · Army · Crab · Places, right Move joystick. Both sticks remain laterally prominent. No extra permanent controls.
- Candidate sizing: top maximum width 920px, bottom 790px; joystick diameter clamp(68px,19vw,92px); 44px minimum main targets; 8px control radius, 4px gap, 18–23px icons; safe area respected. At 360/390/420/780/1280px, measured stick diameters 68.4/74.1/79.8/92/92px; combined HUD heights 153/160/167/177/177px. These are prototype measurements, not live map measurements.
- All sheets closed on entry. Single contextual floating sheet, compact 360px desktop / 340px mobile maximum; expanded 520px desktop or available mobile width. Close, Escape, focus return, resize control and internal scroll. Preserve drafts and data. No automatic closure of forms, chat, errors or consent. Informational preview toast 6s, recoverable in Events; production must respect current event source and timing, suspend expiration during interaction and offer persistence.
- Reuse Joyero day/night colors above; visible focus and explicit selection state. No color-only semantic seal. 140ms UI transition; respect reduced motion. Original crab_body.js GLIDE/GREET/SETTLE and existing ACHO mathematical animation, gamepad harmonics, palette_cycle.js and semantic_table.js remain canonical. No new map lighting or geometry.

### Integration crosswalk
Source WEB baseline ada2e461945bcd245b72b3d7bcc0772f485483f7. Camera/Move: map_view_joystick.js. Tutorial: terminal_panel.js, welcome_card.js, first_adventure.js. Chat: terminal_panel.js, panel_sheet.js, Guide/Chat Live/Radio/Echoes. Audio: ow_topbar.js and AtlasAudioOnly. Events: echo_feed.js, visitor_view.js, gestation_toast.js, holdings_map.js. Settings: settings_sheet.js, type_scale.js, acho_night.js and existing consent. Interact: building_sheet.js, selected entity. Army: visitor_play.js, visitor_view.js, visitor_battle_ui.js, holdings_view.js. Crab: visitor profile/House and canonical crab_body.js; ephemeral visit is not a sovereign node. Places: building_sheet.js and way_by_ear.js. Use existing state, handlers and authority. No automatic action on opening, no duplicate ledger, no fake nearby count, no fake PvP or node. Preserve cost, odds, eligibility and confirmation. No forced replacement of terrain.

### Evidence and handoff
Isolated HTML HUD with neutral placeholder: no network, game engine or live state. Local Chromium: 360x740, 390x844, 420x900, 780x900, 1280x800, each day/night; 10/10 conditions passed for horizontal action row, lateral sticks, >=44px main targets, no page horizontal overflow, nine panel open/close, Escape and focus return, example building card, size toggle, local draft preservation and demo notification recovery. No JS exceptions in measured runs. Direct file navigation was blocked by local Chromium policy; document content was tested directly. Physical touch, large text, forced colors, actual joystick control, game engine, multiplayer and ACHO live parity remain NO_DATA(not_run). D independently repeats tests before integration. No production change or deployment.

### Art archive index
The accompanying offline archive Beauty-Master-01-Joyero.zip preserves 19 original reference files, verification.json, interface.html, verify.py, CONTRACT.md, and full SHA-256 reference manifest. Archive bytes are delivered separately, not embedded in this repository. Original Beauty 01 four compositions retained as PNG/SVG plus overview; historical land scale studies retain layout only, not world direction. The four underwater concepts and the final simplified underwater composition are illustrative. The owner-selected prior mobile layout is the reference for lateral joystick presence and panel placement.
Reference hash prefixes (16 hex), in archive order:
1. Desktop day closed PNG f9e95668449929ec; SVG 82d6621f714b215d.
2. Desktop night chat PNG a635bd4433b7da2e; SVG 5c2f8ac6956c3b12.
3. Mobile day places PNG 0dea448887b707ff; SVG 995c232e2b9426d7.
4. Mobile night closed PNG 32e34fba3703d2cc; SVG ab397ad2b2602060.
5. Original overview 1d4e07b24cad34c5.
6. Historical terrestrial scale study set 209696cf982a8ab3, cac83054659fa740, 125be81e1418266f, c29f08441a37f242.
7. Underwater reference set 1ff46a9c12f92bae, ce2064f99fcf49f6, 607dd306c621c361, 5da08d330b6f786b.
8. Simplified underwater composition f0b2cc307c13aa42.
9. Owner-selected layout 78eec2798aab63ae.

Beauty proposes; Codex CLI integrates; ACHO verifies visual/audio/machine semantics; D witnesses; the Sovereign retains merge/deploy authority. One underwater world, many players, two joysticks, four actions.


## Open World — Beauty Master 02 · interaction, expression and visual integrity

Owner approves all seven interaction refinements, the common crab expressive language and a visual validator. Master 01 remains byte-preserved as offline archive SHA256 c34912894c5695c41b79a788fb9dc71fc61614ea85bb5e0c72c8d6210c6bd1f7 and its documented section above is unchanged. The APP visual closure, original map and both crab renderers remain unchanged. This is a non-served candidate, not a claim of a connected game.

### Interaction refinements (WEB candidate #1003)
- HUD idle surface alpha 90% after 3500 ms, restored on activity; text/icons and hit targets never fade. No calm dim while a panel is open, a hold/drag or keyboard focus is active, or motion disabled.
- Session memory per panel, clamped between HUDs on resize; keyboard arrow move/Shift+arrow resize, pointer drag and compact/expanded control. No extra permanent control or persistent store. Two fixed joystick identities (Camera/Move), visual swap for left-handed users, four horizontal actions. ACHO checks reading order.
- 550 ms hold opens help without executing primary action, canceled by pointer motion >10 px; suppress release click, F1 equivalent. Use canonical haptics preference and existing 8 ms tap pattern; explicit accepted selection or measured limit edge only, 180 ms cooldown, no duplicate pointerdown on opted controls. Actual limit edge not connected.
- Panel transparency 90–100%; measured mathematical worst-case text contrast of 90% paper alpha over arbitrary RGB backgrounds: night 7.77:1, day 6.62:1 (paper/ink and muted only). No opacity change to text.
- Positive allowlist for empty-map dismissal: Places only, fail closed on protected marker, form, input, alert or modal. Chat, consent, decisions, errors and other action sheets never auto-close. Live integration must verify empty hit. Info events recoverable, no critical auto-expiry.

### Common expression language (WEB candidate #1004)
A pure pose projection consumes canonical crab_body.js, its pose/GREET/SETTLE/gazeOf and a required trusted host evidence verifier. Curiosity, local greeting, peer greeting (separate real event), listening, conversation, processing, rest, available interaction, orientation, human authorization wait, and verified danger. Shared text in visual, auditory and machine frame. Source/time/expiry/evidence checks; unknown, simulated, stale or unverified evidence returns neutral NO_DATA. No new semantic seal, signature, game effect, identity or movement. Preserve the WEB pre-signature ghost and APP body as-is. Normalized source names are proposed integration contract, not actual live event claims. ACHO owns live adapters and concurrent expression precedence, D witnesses. Reduced motion and secondary-off preserve meaning in static pose.

### Validator and handoff
Reuse Master 01 verify.py and extend via verify_master02.py; retain existing APP test_talk_crab_rest, test_public_names, test_app11_ui_p0, test_voz_lectura and test_panel_cabecera, WEB canonical haptics/crab/sound/UX cases and ACHO semantic table. No gate weakening. Candidate browser original 10/10 + extended 10/10 (360/390/420/780/1280 day/night); 10/10 deliberately bad DOM/geometry/palette/contrast mutations detected. Haptics 4/4 directed Node cases; expression 17/17 against exact WEB body and 17/17 against exact APP body (fixtures only). Source SHA256 HUD 00e1c2f21b02d6f127783d034b9bf16b946928a9a039f468a9ad14f42a1b0f09; expression 89f4c2591f9e36b92f789cd62ce68c3dc7e609d6f735c8b96b0d8340af3a297f. Real map/joystick edges, peer/danger events, real haptic, large text/forced colors, audio/AT and full CI remain NO_DATA(not_run). Candidate code is in non-served docs; use exact HEAD review, existing gates and seal/caching workflow before integration. See [WEB #1003](https://github.com/piskyRpapalo/preceptoros-web/pull/1003) and [WEB #1004](https://github.com/piskyRpapalo/preceptoros-web/pull/1004). No deploy. Beauty preserves Joyero; Codex CLI owns integration; ACHO and D verify.
