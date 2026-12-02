# Changelog

All notable changes to **Imladris on Web** are documented in this file.

## [0.3.0] - 2026-12-02

### Added
- **Full Native Imladris (`v0.45.0`) Functional Parity**:
  - **Qualitative Analysis & Cytoscape Studio**: Plain-text `{.qual}` spans, SQLite/PostgreSQL `qual_codes`/`qual_segments`/`qual_audit_log`, SHA-256 Source Data Verification (SDV), immutable ALCOA+ audit log, Blinded Dual-Coding mode, Evidence Matrix (CSV/TSV/Quarto export), Cohen's Kappa, Fleiss' Kappa, Krippendorff's Alpha, Fisher's Exact enrichment, Thematic Saturation Curve, interactive SVG co-occurrence/bipartite graph, lossless CX2 & GraphML import/export, and local CyREST push.
  - **Clinical & Bioinformatics Studios**:
    - **Elbereth (ICH E9 Biostatistics)**: Continuous, Proportions (Casagrande-Pike), and Schoenfeld Survival sample size models, SVG Power Curve, and CDISC ADSL/ADTTE/Cox code generation.
    - **Yavanna (Bio-Entity & RT-qPCR)**: Oligonucleotide $T_m$/GC%/MW/Reverse-Complement, Livak $2^{-\Delta\Delta C_t}$ qPCR calculator, UniProtKB & multi-species Ensembl (`species:symbol`) resolver.
    - **Taniquetil (AlphaFold)**: AlphaFold DB lookup, confidence-banded SVG pLDDT plot, and `bio3d`/`biotite` snippet insertion.
    - **Arekyer (Galaxy Project Bridge)**: Galaxy histories & datasets browser (`usegalaxy.eu`, `usegalaxy.org`, `usegalaxy.org.au`, custom HTTPS) with memory-only API key handling and `httr2`/`pandas` chunk generation.
  - **Authoring Studios & WYSIWYG RTF**:
    - **Math & Chemical Reaction Studio (`Ctrl+M`)** with live KaTeX preview and `\ce{...}` presets.
    - **Bi-directional Mermaid Flow Studio (`Ctrl+Shift+D`)** with draggable SVG node/edge editor.
    - **Publisher & Presentation Templates**: Top 10 LaTeX publisher templates + 10 citation styles, Beamer/Marp/RevealJS/Quarto/Slidev/Typst decks, `.Rproj` and `.rtf` scaffolding.
    - **Apple TextEdit-Style WYSIWYG `.rtf` Editor** (`RtfCodec` + `RtfEditorPane`).
  - **DataGrid, Outline, Themes, Command Palette & Help Hub**:
    - **DataGrid Viewer**: `.csv`, `.tsv`, `.csv.gz`, `.vcf`, `.bed`, `.gtf`, and live kernel DataFrames (`pandas`, `polars`, `AnnData`, 2D numpy) with 50-column pagination, sort, filter, and column statistics.
    - **Document Outline Pane**: Live headings, code chunks, `@fig-`/`@tbl-`/`@sec-`/`@eq-` cross-references, and manuscript stats.
    - **18 Ptyxis / Rewaita Palettes + 9 GNOME Accent Colors + Eye-Friendly Sepia Mode** (`PreferencesModal`).
    - **Command Palette (`Ctrl+K`)**, **Keyboard Shortcuts (`Ctrl+?`)**, **Onboarding Tour**, and **11-Domain Help Hub (`F1`)**.
  - **Execution, Citations & AI Upgrades**: Stateful **SQL** engine + **ODP** export in `imladris-runner`; **PubMed PMID** resolution; Markdown rebuttal & `.comments.json` export/merge; **Elrond Direct Editor Writing (`Ctrl+Shift+E`)** preserving `#|` Quarto options + PHI/PII Lock.
- **Browser Standalone Mode Parity**: Pure `@imladris/shared` fallbacks in `localStore.ts` so all studios work offline/static without a backend server.

## [0.2.0] - 2026-11-25

### Added
- **Authentication, Admin Panel Center & Database**: User management (create, enable/disable, password reset), global access levels (`FULL`, `EDITOR`, `REVIEWER`, `VIEWER`), PostgreSQL 16 + SQLite dual-dialect support, and Nginx reverse-proxy compatibility for internal networks and external HTTPS deployments.
- **Institutional SSO**: Dynamic OIDC, ORCID, SAML, and LDAP provider configuration and login flow.
- **Classroom & Lab Assignments**: Course management, bulk CSV roster sync, LTI 1.3 launch endpoint, 1-click per-student workspace forking, SHA-256 submission snapshots, and grading.
- **Multi-Environment Container Toolchains**: Selectable Python 3.12, R 4.4 + Bioconductor, Julia 1.11, and Quarto + TeXLive runtime profiles.
- **Compliance & 21 CFR Part 11**: Searchable audit log with CSV/JSON export and cryptographic electronic signatures with password re-verification.
- **Double-Blind Peer Review, Git/Zenodo Archival, Template/Zotero Hub, Departments & HPC/GPU Queue**: Expiring anonymized referee links, Git commit/push & `.mallorn.json` archival deposits, shared journal/ICH E9 templates, delegated Department Admins, and Slurm/GPU batch job queuing.
- **Branding**: Transparent SVG branding icon and favicon.

## [0.1.0] - 2026-11-24

### Added
- **Real-Time Collaborative Workbench**: Yjs CRDT + Hocuspocus WebSocket server, CodeMirror 6 editor, Focus & 4-Pane RStudio workbench modes, live presence avatars, and atomic disk persistence.
- **Inline Article Comments**: Line-anchored comment threads, replies, resolve/reopen workflow, and RBAC gating (`OWNER`, `EDITOR`, `REVIEWER`).
- **Git-Like Revision History**: Content-deduplicated Yjs snapshots, named checkpoints (`POST /api/workspaces/:id/revisions`), unified line diff viewer, and one-click revision restore.
- **Lab & University Access Control**: Invite token generation with role scoping (`EDITOR`, `REVIEWER`, `VIEWER`), atomic token redemption, member role management & revocation, `REGISTRATION_MODE` (`open`, `invite`, `closed`), `ALLOWED_EMAIL_DOMAINS`, and `AIR_GAPPED_MODE`.
- **Execution & Export**: Isolated FastAPI runner (`imladris-runner`) with persistent stateful Python worker, matplotlib plot capture, Shared/Personal kernel modes, Pandoc export (`html`, `pdf`, `docx`, `rtf`, `odt`, `latex`, `revealjs`, `ipynb`), and `.mallorn.json` provenance bundles.
- **Self-Hosting**: Docker Compose, rootless Podman Compose (`scripts/install-web.sh`), Caddy TLS VPS overlay, and Kubernetes base manifests (`deploy/k8s/`).
