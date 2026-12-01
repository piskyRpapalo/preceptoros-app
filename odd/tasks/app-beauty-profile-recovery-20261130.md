# APP Beauty profile recovery · 2026-11-30

## Scope

Recover the owner-facing APP appearance from the existing Joyero/Beauty source, preserving all later functional features. The only approved visual compaction in this task is the second, interior action/filter rail of each panel; do not replace the panel architecture or redraw it.

The source references are the APP merges `38ec6b02` (#474), `7fda37c9` (#475), `b14e708d` (#478), `ef43d234` (#486), `e4acd3c7` (#487), and `0a547684` (#488), plus `docs/JOYERO-APP.md`.

## Profile boundary

- Keep `PUBLIC`/BYO's private-route and asset exclusions unchanged. It is a deterministic public projection, not the owner APP shell.
- `OWNER` is selected explicitly with `-PappProfile=OWNER`; do not change the default profile or install/publish a build in this work unit.
- The hypothesis that the reported APK used the `PUBLIC` projection is unverified until its exact artifact/profile is inspected. Missing artifact evidence is `NO_DATA(apk_not_available)`.

## Acceptance

- Compare the source and packaged-profile HTML/CSS/feature inventory against the six referenced merges; preserve the current Talk Clean/Copy/All, connection, and subsequent functional features.
- Produce local, labeled pre-install screenshots for source `OWNER` and generated `PUBLIC` projection at the same viewport. They are browser previews, not physical-device or installed-APK evidence.
- Run the repository gate and relevant profile/privacy tests. Report Python versions actually measured; never infer 3.10–3.14 compatibility from one interpreter.
- Do not install or publish without complete tests, exact artifact/profile evidence, and destination authorization.

## Rollback

Keep the existing `PUBLIC` default and source profile boundary. If the comparison changes any panel structure beyond the approved interior rail, remove that integration and recover from the six source commits before another review.

## Evidence

Pre-install source/profile captures and measured limitations: `reports/beauty-profile-recovery-20261130/receipt.md`.

## Verification results

- `HEAD` is `145bf82323a91539954a324a83b984c923b2851d`; all six named Beauty/Joyero merges and `2cd8fdbe` are ancestors. No modified path overlaps the `2cd8fdbe` commit; no test files were reapplied from it.
- `git diff --stat 0a547684 145bf823 -- interface/app.html interface/app.css`: 2 files, 36 insertions, 2 deletions. The only post-#488 panel styling is the Talk interior action rail; owner panel HTML/CSS was not rewritten. No served assets changed, so no cache/version bump was made.
- `./bin/pruebas`, two independent runs: each 2,872 tests, 227 suites, 6 runners; 16 skips per run; sabotage 47/47 detected. `test_privacidad_arbol.py` is `NO_DATA` because `PRECEPTOROS_PRIVATE_SCAN_TOKENS` is not mounted; APK-only checks are `NO_DATA` because no sealed APK is available.
- Directed Python compatibility run: 73 tests per interpreter on Python 3.10, 3.11, 3.12, 3.13 and 3.14; all pass with 1 skip each. Browser screenshots are static previews only; service-worker delivery and physical APK remain unmeasured.
- Coordination: native PreceptorOS MCP/ORC relay is unavailable. The local, read-only Codex CLI request timed out at 600 seconds without a report (`NO_DATA(codex_timeout_600s)`). No install, publication, commit or PR was performed.