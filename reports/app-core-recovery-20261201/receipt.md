# APP Core recovery receipt · 2026-12-01 · Linux x86_64

- `origin/main=71350775` merged in `b09da8ab`; code fix `d2e69f6`. `2cd8fdbe` and six Beauty merges are ancestors; no batch reapplied (`test_energia_estado.py` only has fixture-close changes).
- `helios_energy.py:4,36,116` uses `timezone.utc`; guardrail and inventory deltas are source-specific.
- Full discovery `test_*.py`, Python 3.10–3.14: 2,734 each, `OK`; 24 skips on 3.10–3.13, 16 on 3.14. `./bin/pruebas`: 2,876/2,876, 228 suites, 6 runners, 16 skips; sabotage 47/47.
- Strict Python 3.13 ENERGY: 13/13, no warnings; full discovery emits `ResourceWarning`s and one duplicate ZIP-name warning. `NO_DATA(test_privacidad_arbol_private_tokens_unmounted)`; native MCP unavailable. No install, device E2E, merge or deployment.