# R4.2 · Talk history window

Existing backend returns a bounded recent window and an explicit hidden count. Do not imply complete history when a later refresh omits rows. Keep a visible and machine-readable gap notice; reject conflicting duplicate IDs within the same response before mutating drafts or cursor. A retry can read the same window again. No claim of remote sync or recovery of omitted rows; no backend or new store. Exact source cap retained, cache v256. Physical and cross-device evidence remain separate.
