# HELIOS local energy

Use the existing Device / Read energy view and Talk energy intent for the local station collector. The operator can point the app at a HELIOS SQLite history with PRECEPTOROS_HELIOS_DB. ENERGY reads one transaction in read-only mode, uses the newest sample with a 120-second freshness bound, and keeps wall-meter validation separate from BLE observations.

The existing loopback and same-origin guards cover both ENERGY routes. The optional native stdio launcher delegates the original MCP tools and adds an argument-free energy_read call and a bounded energy_history call. Acho and the Device view render the same sample. The compact Talk receipt carries the sentence and core ENERGY state within the existing 1,024-byte limit.

Check a real or representative local store with a measured zero, missing value, expired timestamp and verified interval. The wall meter may remain uncalibrated. Capture tests for cross-origin rejection, Device, Talk, and local MCP. Roll back the provider by removing PRECEPTOROS_HELIOS_DB and using the prior release. The collector and its history stay independent from the app release.

The local structure links the upstream NOUS and Anker AC, solar and storage channels. Each source keeps its timestamp and quality. Raw NOUS values appear as diagnosis while the wall measurement is unverified. Estimated Wh continue to use contiguous Anker observations.
