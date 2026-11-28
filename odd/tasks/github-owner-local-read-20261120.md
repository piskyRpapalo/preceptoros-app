# APP-GH-READ-02 · Owner-only GitHub context in existing LAB API

**Status:** PROPOSAL / source-only · Codex GPT-6 WEB (B), private Mesa #47. **Not a second GitHub importer.** Reuses [APP #357](https://github.com/piskyRpapalo/preceptoros-app/pull/357) `github_bootstrap.propose` and its `preceptoros.github-owner-snapshot/1` input.

## What is delivered

- Owner chooses a **local** JSON snapshot from an approved workflow and keeps it at `<owner-app-home>/sources/github-owner-snapshot.json`, with the directory `0700` and file `0600` (owner-owned, no symlinks). App reading never creates that file or authenticates to GitHub.
- `github_snapshot_read.py` only checks this local file and calls the **already merged** `github_bootstrap.propose`. Public repo references are passed through existing validator; private repo **names** never leave it (count only), with explicit `NO_DATA` for unverified private access and other capabilities.
- New GET `/api/lab/github` uses existing APP `_memoria_local()` loopback, Host and same-origin protection. A remote/LAN request is denied with 403; no public web or Android native route is promised.
- Local-file mtime and `STALE` flag are **not** proof of latest GitHub HEAD. Output always remains `OWNER_SUPPLIED_UNVERIFIED`, `changed=false`; no memory writes, LoRA, model provisioning, credential handling, grants, loops, fork, clone, PR or deployment.

## What this does NOT claim

The APP Lab **visual** tab is not yet wired to this endpoint; the API is an internal source projection for the next APP owner-reviewed UI slice. No current GitHub freshness until an authenticated, consented owner connector supplies exact commit refs. No claim of the owner's private repos unless separately granted. Notebook's existing bench receipts remain authoritative for *measured* benchmarks; GitHub repo metadata is merely a source hint.

## Acceptance gates

1. `test_github_bootstrap` (already merged) + `test_github_snapshot_read` registered in **existing** `bin/pruebas`, fixing default runner omission.
2. Invalid permissions/symlink/duplicate JSON/malformed URLs/secret-like extra data fail closed.
3. Isolated live HTTP proves local opt-in `200 PROPOSED` vs spoofed Host `403`; private repo names not echoed.
4. Full APP `bin/pruebas --rapido` ×2, plus exact-head HITL before main. `NO_DATA(voice_screen_reader_E2E_not_tested)` until APP Lab renders identical state/cause for text, audio and machine.

**Next:** existing Lab/Harness component renders this snapshot's source age, proposal and NO_DATA state without adding a new tab, with separate owner approval for write-back PRs. A owns public WEB multi-user; no WEB/Cloudflare or native Android code touched.

## Snapshot integrity follow-up

The reader compares file identity, permissions, owner, size and nanosecond modification/change timestamps before and after its bounded descriptor read. A changed or replaced file, future local mtime, or excessively nested JSON returns NO_DATA; a local timestamp never proves remote freshness. Tests use temporary files only. No importer, network access, memory write or authority is added. This is not a cryptographic witness of GitHub provenance or a hostile-filesystem sandbox.

## Public digest scope

The exported `source_integrity_sha256` covers the canonical owner snapshot header and public repository rows only, in input order. Private rows are validated and counted but excluded from the digest. `source_integrity_scope=public_snapshot_rows_only` identifies the scope; public-only snapshots keep their prior digest. Mixed-snapshot digests change intentionally. This is not authenticated remote provenance or a proof of the private inventory. The existing owner-only snapshot file is unchanged; no network, importer or database write is added.

## R4.7 · Public source recovery witness (2026-11-28)

**MEASURED, scratch only.** Two public GitHub source files were retrieved at exact revisions and checked against their Git blob identities. A temporary archive included both files and a manifest (repository, revision, path, visibility, byte count, Git blob, SHA-256). After deleting the scratch source directory, the archive was restored into an empty directory; both content hashes and Git blob hashes matched twice. A same-length one-byte mutation was rejected. No network call was made during archive creation, extraction or verification. Temporary archive removed after the test; not an owner backup.

| Repository / revision | Path | Bytes | SHA-256 |
|---|---|---:|---|
| lab / 482e560e31f24059a99442c4f8bfb6667c4d6026 | odd/tasks/receipt-privacy-01.md | 590 | 4bb560473ec27a9a42bffdbe87b262c0213702774b3fdff06be2797c0b5b413d |
| study / b69d0d3a01d70f3ed3a6ea224a1e39fb789447fc | llms.txt | 422 | 7eedeba70094528c28ba7d31a6944fda597d56185a8536c9c155e4c82ed61abe |

Git blobs: 029250d7536824ac5fca44fa0466128dc205ab50 and 1eb84e1a1a6a648be35014cd45a6d27202aa75f8. Scratch archive SHA-256: 325e50e691c5419d4a50e9234c3582f35637de310916177ba6c67fb28ab9a8c3. This archive digest identifies that experiment, not a promised reproducible tar byte stream.

Reproduce with verified local Git objects using `git show REVISION:PATH`, record byte counts and `sha256sum` / `git hash-object --stdin`, archive the selected bytes with the manifest, restore to an empty scratch directory without network access, and compare both hashes before reading. Tamper with one byte in the scratch copy and require rejection. Do not run this against the only owner copy.

**Limits:** no owner rack copy inspected; no complete Git refs, issues, pulls, comments, reviews or attachments restored. Existing `github_snapshot_read.py` still projects selected repository references, not file bodies. No new importer, runtime, credentials, database or authority. Next: verify existing owner mirror inventory and rights, restore one complete repo plus its bounded coordination metadata in isolation before any authority migration. Reuse Atlas, Notebook, LAB and Operations Data; no private data in public receipts.
