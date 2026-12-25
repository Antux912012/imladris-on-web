# Global Software Regulatory & Compliance Statement — Imladris on Web

**Effective Date:** 2026-12-25  
**License:** `Apache-2.0` for core web studio components (`packages/shared`, `apps/api`, `apps/web`, `services/runner`). Optional commercial Enterprise Pack modules are licensed separately (see `NOTICE` and `LICENSE`).  
**Related Docs:** [PRIVACY.md](PRIVACY.md) · [SECURITY.md](SECURITY.md) · [NOTICE](NOTICE)  
**Disclaimer:** This document summarizes good-faith technical and open-source compliance measures. It is **not** formal legal advice and does not substitute for qualified legal counsel in your jurisdiction.

## 1. Software Classification & Operator Responsibility
- Imladris on Web is **free, open-source, self-hostable scientific notebook software** (offline-first web studio with optional VPS sync and runner container).
- It is **not** a medical device or maintainer-operated SaaS service.
- Provided **"AS IS"**, without warranty of any kind to the maximum extent permitted by applicable law, preserving any non-excludable statutory consumer guarantees.
- Self-hosting organizations are responsible for configuring TLS, authentication, `AIR_GAPPED_MODE=true` where required, retention policies, and any applicable regulatory validation (e.g., HIPAA, GDPR DPA, 21 CFR Part 11).

## 2. Jurisdiction Alignment Matrix

| Jurisdiction | Key Frameworks | How Imladris on Web Aligns |
|---|---|---|
| **EU / EEA** | GDPR, Cyber Resilience Act (CRA), AI Act, ePrivacy | Zero maintainer telemetry or ad cookies; self-hosted data residency; `AIR_GAPPED_MODE=true` blocks external calls; rootless/non-root unprivileged runner; `SECURITY.md` hardening checklist & private reporting. |
| **United States (US)** | CCPA/CPRA, FTC Act, HIPAA (operator responsibility) | Zero sale/sharing of personal info by maintainer; optional invite-only registration and air-gapped mode for restricted labs. |
| **Canada (CA)** | PIPEDA, Quebec Law 25 | Self-hostable in-country storage; zero remote collection by maintainer. |
| **Brazil (BR)** | LGPD, Marco Civil da Internet | Self-hosted data control; zero maintainer-side processing. |
| **Montenegro / MENA (ME)** | ZZPL (Montenegro), UAE PDPL & regional equivalents | Full self-hosted data residency; zero cross-border transfers by maintainer. |
| **Japan (JP)** | APPI | Zero collection or transfer of personal information by maintainer. |
| **Australia (AU)** | Privacy Act 1988 (APPs), ACL | Zero maintainer collection; preserves non-excludable statutory consumer guarantees. |
| **New Zealand (NZ)** | Privacy Act 2020, Consumer Guarantees Act | Zero maintainer collection; respects non-excludable statutory rights. |
| **Mexico (MX)** | LFPDPPP | Zero maintainer collection or transfer of personal data. |

## 3. Non-Affiliation, Security & Limitations
- **Vulnerability disclosure & self-hosting hardening:** See `SECURITY.md`.
- **Privacy & operator responsibility:** See `PRIVACY.md`.
- **Limitations:** Nothing in this repository limits rights or liabilities that cannot legally be excluded under mandatory local law.
