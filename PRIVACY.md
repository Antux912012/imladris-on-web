# Privacy Policy — Imladris on Web

**Effective Date:** 2026-12-25  
**Maintainer:** Imladris on Web is open-source, self-hostable software maintained by Antonio De Gaetano. The maintainer does **not** operate telemetry servers, collect analytics, sell data, or process end-user personal data from self-hosted instances.

## 1. Data Collected by the Maintainer
- **None.** Self-hosted deployments send **zero** telemetry, usage analytics, or crash reports to the maintainer.
- **No third-party advertising cookies** or tracking SDKs.

## 2. Self-Hosted Deployment Responsibility
When an organization or individual self-hosts Imladris on Web (`apps/api`, `apps/web`, `services/runner`), **that operator** acts as the data controller/business for user accounts, notebooks, and logs stored on their server:
- Offline-first browser storage stays local to the user's device until synced to the operator's server.
- Operators in regulated or PHI environments should enable `AIR_GAPPED_MODE=true`, `REGISTRATION_MODE=invite` (or `closed`), and HTTPS/TLS termination (see [SECURITY.md](SECURITY.md)).
- Any optional third-party AI provider or external DOI/arXiv lookup configured by the operator/user is governed by that provider's own privacy policy.

## 3. Regional Privacy Rights Summary
For self-hosted instances, requests for access, correction, deletion, portability, or objection must be directed to **your deployment operator** (the maintainer has no access to self-hosted data):
- **EU / EEA / UK (GDPR)**, **US (CCPA/CPRA)**, **Canada (PIPEDA / Quebec Law 25)**, **Brazil (LGPD)**, **Montenegro (ZZPL) & MENA/UAE (PDPL)**, **Japan (APPI)**, **Australia (Privacy Act 1988 / APPs)**, **New Zealand (Privacy Act 2020)**, and **Mexico (LFPDPPP)**.

## 4. Contact
For repository privacy notices or questions: https://github.com/Antux912012/imladris-on-web/issues
