# Imladris on Web v0.4.0 — Full Parity & Multi-Author Collaboration Audit

**Date:** 2026-12-28  
**Target Codebase:** `/run/media/antonio/DevDisk/Projects/imladris-on-web` (compared against **native Imladris v0.50.1**)  
**Panels:**
1. **Academic Publication, Collaboration & Security** (`hocuspocus.ts`, `disk-sync.ts`, `export.ts`, `citations.ts`, `comments.ts`, `git.ts`, `auth.ts`, `ssrf.ts`, `logger.ts`, `CollabEditor.tsx`, `CommentsPane.tsx`, `CitationsPane.tsx`, `ShareWorkspaceModal.tsx`, `GitHubRepoModal.tsx`, `githubStore.ts`, `localStore.ts`)
2. **Informatics, Math, Natural Sciences & Physics** (`execute.ts`, `hpc.ts`, `toolchains.ts`, `datagrid.ts`, `ConsolePane.tsx`, `LivePreviewPane.tsx`, `MathChemStudioModal.tsx`, `MermaidFlowStudioModal.tsx`, `DataGridModal.tsx`, `CommandPaletteModal.tsx`, `PlotsPane.tsx`, `EnvironmentPane.tsx`, `services/runner/`)
3. **Bioinformatics, Biology, Chemistry, CRA & Clinical Compliance** (`qual.ts`, `compliance.ts`, `bridges.ts`, `ai.ts`, `admin.ts`, `hub.ts`, `QualWorkbenchModal.tsx`, `ComplianceSignModal.tsx`, `ScientificStudiosModal.tsx`, `ResearchHubModal.tsx`, `HelpHubModal.tsx`, `ElrondAiPane.tsx`, `AdminPanelModal.tsx`)

---

## Executive Summary

| Severity | Count | Key Themes |
|---|---|---|
| **P0 — Critical** | **8** | Live Yjs overwriting `git pull`, audit logger failing open, blinded dual-coding leak, fabricated AlphaFold pLDDT bar plot, 4-regex HIPAA Safe Harbor gap, non-blinded `qual/sync` wipe, no OS/container isolation in runner, ignored `toolchainImage` |
| **P1 — High** | **13** | Per-doc persistence race, static comment anchors + no WS refresh, empty Zenodo deposit, Git remote TOCTOU SSRF, stale-disk e-signatures, hard-delete on `qual_codes`, Krippendorff CI/pairing, mixed-content CyREST, fake HPC dispatch, leaked R/Julia/Bash PIDs, stateless R/Julia, cumulative `RLIMIT_CPU(120)`, broken KaTeX CSS & unrendered Mermaid in `LivePreviewPane`, blocking `gunzipSync` |
| **P2 — Medium** | **15** | Hidden Julia/SQL in `ConsolePane`, math regex corrupting code blocks, dropped worker stderr, PNG-only `PlotsPane`, Mermaid shapes/IDs, unhandled rejections in `ResearchHubModal`/`EnvironmentPane`, naive line diff in `ElrondAiPane`, BibTeX injection/collisions, `DUMMY_ARGON2ID_HASH`, missing auth audit events, `localStorage` vs `sessionStorage` copy mismatch |

---

## 1. Consolidated P0 — Critical Defects

1. **Live Hocuspocus `Y.Doc` silently overwrites `git pull` & external writes** (`apps/api/src/collab/disk-sync.ts:44-62`, `apps/api/src/routes/git.ts:234-240`)
2. **Audit logger fails open (swallows DB write errors)** (`apps/api/src/audit/logger.ts:18-30`)
3. **Blinded Dual-Coding leaks other coders' spans over the wire & mismatches coder IDs** (`QualWorkbenchModal.tsx:114-139`, `apps/api/src/routes/qual.ts:440-490`)
4. **Fabricated "Per-Residue pLDDT Structural Confidence Plot"** (`apps/web/src/lib/api.ts:77-94`, `ScientificStudiosModal.tsx:1054-1097`)
5. **HIPAA Safe Harbor gap in AI PHI scrubber (only 4 regexes vs. 18 identifiers)** (`apps/api/src/routes/ai.ts:91-97`)
6. **Non-blinded `POST /qual/sync` silently wipes other coders' spans & loses `createdUtc`** (`apps/api/src/routes/qual.ts:360-396`)
7. **No OS/Container isolation between workspaces & host runner** (`services/runner/app/sessions.py:86-113, 296-301`)
8. **Configured `toolchainImage` is silently ignored by runner** (`apps/api/src/routes/execute.ts:79-85`, `services/runner/app/main.py:55, 105-119`)

---

## 2. High-Priority P1 & P2 Summary

- **Collaboration & Git:** Per-document persistence mutex (`disk-sync.ts:69-114`), Yjs `RelativePosition` comment anchors + WS live refresh (`comments.ts`, `CommentsPane.tsx`), Zenodo bucket file upload + error propagation (`git.ts:346-384`), Git remote DNS re-validation (`git.ts:24-48`), `.gitignore`/exclusion guard before `git add -A`, align `GitHubRepoModal.tsx:314` storage text with `sessionStorage`, surface `writeFile` errors.
- **Security & Compliance:** Pre-sign Yjs flush + dedicated `SIGNATURE_HMAC_SECRET` + `GET /signatures/:id/verify` (`compliance.ts:207-227`), soft-delete `qual_codes` (`qual.ts:242-279`), real startup `DUMMY_ARGON2ID_HASH` (`auth.ts:207-211`), auth audit events (`auth.ts`), BibTeX escaping + collision-free keys + rate limit (`citations.ts`), centralize `EgressGuard` + outbound audit ledger.
- **Execution, Preview & DataGrid:** Remove cumulative `RLIMIT_CPU(120)` on persistent Python workers (`sessions.py:90`), track R/Julia/Bash PIDs for `/restart`, guard HPC cancel DB status (`hpc.ts`), inline KaTeX CSS/fonts + `katex/contrib/mhchem` + safe math tokenizer skipping code fences (`LivePreviewPane.tsx`), expose **Julia** & **SQL** in `ConsolePane.tsx:102-104`, streaming gunzip + vectorized DataGrid filter/sort, SVG support in `PlotsPane.tsx`, error handling in `ResearchHubModal.tsx` & `EnvironmentPane.tsx`.
- **Biostats & Bio/Chem:** Interval-overlap/IoU pairing + bootstrap CIs for Krippendorff's α (`packages/shared/src/qual.ts`), relabel global pLDDT summary fractions honestly until PDB/mmCIF B-factor parsing ships, LCS/Myers diff in `ElrondAiPane.tsx`, explicit context toggle before sending 2,000 chars of manuscript to AI.

---

## 3. Feature Parity Matrix (Native `v0.50.1` vs. Web `v0.4.0`)

| Capability | Native Imladris v0.50.1 | Imladris on Web v0.4.0 |
|---|---|---|
| **Real-time Yjs CRDT co-authoring** | Async WebSync + Git | ✅ Built-in Hocuspocus Yjs (needs `git pull` reload + comment WS sync) |
| **21 CFR Part 11 e-signatures** | Planned | ✅ Built-in password re-auth + HMAC (needs Yjs flush before sign) |
| **Lean 4 runner & 2D/3D Geometry Studio** | ✅ Full (`LeanRunner`, `LeanGeometryDialog`) | ❌ Missing |
| **Centralized `EgressGuard` + hash-chained `audit_log`** | ✅ Implemented | ❌ Missing (ad hoc per-route checks, unchained logs) |
| **SantaLucia (1998) NN oligo `Tm`** | ✅ Implemented | ❌ Missing (Wallace/Marmur-Doty) |
| **Chain/model/altLoc PDB parsing** | ✅ Implemented | ❌ Missing (synthetic fraction bars) |
| **Galaxy `dataset_collection` support** | ✅ Implemented | ❌ Filtered out (`bridges.ts:496`) |
| **Persistent R & Julia kernels** | ✅ Implemented | ❌ Stateless CLI (`sessions.py:296-301`) |
| **SVG/PDF plot capture & `siunitx`** | ✅ Implemented | ❌ PNG-only (`py_worker.py:327`) |
| **Streaming output & lockfiles** | Partial | ❌ Buffered HTTP JSON; mutable `:latest` images |

---

## 4. Top Collaboration Upgrades (Single Project, Many Authors)

1. **Unify Hocuspocus + Git + Disk Writes** — Mutex per doc + reload `Y.Doc` on `git pull` + multi-author `updatedBy` tracking.
2. **Live Comment Threads with Yjs `RelativePosition`** — Inline gutter markers, click-to-jump, instant WS refresh across co-authors.
3. **Blinded Dual-Coding & Adjudication Queue** — Server-side `?blinded=1` filtering on all 4 qual endpoints + side-by-side discrepancy resolution logged to hash-chained `qual_audit_log`.
4. **Shared Execution Queue & Streaming Logs** — Show who is running what on `SHARED` kernels with live WS stdout/stderr streaming and cooperative cancel.
5. **Pre-Sign Yjs Flush & Sequential Co-Signature Routing** — Author → Biostatistician → PI/QA sign-off on exact synced document snapshot.
6. **True Containerized Runner & Digest-Pinned Toolchains** — Per-workspace rootless runner isolation with `--network=none` by default and `@sha256:` pinned images.
