# OfferTrust — Transparent & Verified Recruitment Offer Portal

![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-Flash-4285F4?logo=googlegemini&logoColor=white)
![PDFKit](https://img.shields.io/badge/PDFKit-QR_Enabled-F97316)
![JWT](https://img.shields.io/badge/Auth-httpOnly_JWT-171717)
![Tests](https://img.shields.io/badge/Tests-58%2F58_Passing-16A34A)
![License](https://img.shields.io/badge/license-ISC-blue)

---

## Table of Contents

1. [Executive Summary & Problem Statement](#1-executive-summary)
2. [Gap Analysis & Hardening Evolution](#2-gap-analysis--hardening-evolution)
3. [High-Level Architecture Diagram](#3-high-level-architecture-diagram)
4. [Application Modules & Services Breakdown](#4-application-modules--services-breakdown)
5. [Core Trust & Verification Workflows](#5-core-trust--verification-workflows)
6. [AI Fraud Analysis & Hashing Layer](#6-ai-fraud-analysis-layer)
7. [Data Models & Schemas](#7-data-models--schemas)
8. [Role-Based Access & Privacy Design](#8-role-based-access--privacy-design)
9. [Developer Setup & Local Development](#9-developer-setup--local-development)
10. [Environment Variables Reference](#10-environment-variables-reference)
11. [API Reference](#11-api-reference)
12. [Testing & Build Verification](#12-testing--build-verification)
13. [Hackathon Evaluation Criterion -> Evidence Mapping](#13-hackathon-evaluation-criterion---evidence-mapping)
14. [Security Considerations](#14-security-considerations)
15. [Observability & Audit Integrity](#15-observability--audit-integrity)
16. [Roadmap & Honest Limitations](#16-roadmap--honest-limitations)
17. [Contributing Guide & License](#17-contributing-guide--license)

---

## 1. Executive Summary

**OfferTrust** is a full-stack recruitment trust and offer-letter verification platform built for **Candidates**, **HR Recruiters**, **Company Admins**, **Placement Coordinators**, and **Platform Admins**. It eliminates fake job offers, registration-fee scams, unauthorized company impersonation, and duplicate offer abuse while preserving strict candidate data privacy.

Every official offer issued through OfferTrust receives:
- A unique **Offer ID** (`OT-YYYY-XXXXXX`).
- A **QR-enabled official PDF** generated with PDFKit linking to `/verify/:offerId`.
- A deterministic **SHA-256 document hash** for tamper detection.
- **Google Gemini multimodal extraction** & deterministic fraud scoring (`0–100`) on candidate-uploaded PDFs/images.
- **Privacy-safe duplicate detection** across exact hashes, Offer IDs, `(candidate, company, role)`, and fuzzy matches.
- **Field-level consent controls** allowing candidates to mask sensitive fields (such as CTC) and immediately revoke HR access.
- An **append-only, SHA-256 hash-chained audit trail** with one-click integrity verification.

**Target users:** Job seekers & campus candidates verifying received offers, verified corporate HR teams issuing tamper-evident offer letters, university placement cells tracking anonymized placement outcomes, and platform trust-and-safety teams.

---

## 2. Gap Analysis & Hardening Evolution

Following a strict hackathon evaluation audit, the OfferTrust codebase underwent a targeted hardening pass addressing gaps in security, bundle efficiency, accessibility, testing, and lifecycle management:

| Signal / Area | Initial Audit Finding | Remediation Applied | Status |
| :--- | :--- | :--- | :---: |
| **Code Splitting & Bundle Size** | Dashboard route bundled Recharts into a 406.40 kB page chunk | Routes use `React.lazy()` and `Suspense`; charts now load from a separate lazy chunk. Latest build: 265.05 kB entry, 8.73 kB DashboardHome, 397.53 kB charts (loaded only on dashboards) | ✅ Fixed |
| **Accessibility (A11y)** | Authentication forms and public pages lacked consistent skip navigation, input labels, focus treatment, and automated checks | Added shared skip links, labels, visible keyboard focus, live status/error regions, stronger status contrast, and axe checks for five core pages (`5/5`) | ✅ Fixed |
| **Upload Security** | Multer MIME-only header checking without byte signature verification | Implemented `verifyFileMagicBytes` middleware reading magic byte headers (`%PDF`, `\x89PNG`, `\xFF\xD8\xFF`) before processing files | ✅ Fixed |
| **Route & Param Validation** | Missing Zod body validation on `/upload-verify` and unvalidated ObjectId params | Added `uploadVerifyBodySchema` and `validateObjectIdParam` across company, consent, governance, and notification routes | ✅ Fixed |
| **Gemini AI Hardening** | No API call timeouts, potential re-analysis of duplicate files, unhardened system prompt | Added 30s `Promise.race` timeout, model/file/client-scoped SHA-256 in-memory caching, zero document logging, and hardened anti-prompt-injection system prompt | ✅ Fixed |
| **Offer Lifecycle** | Missing `'Expired'` offer status in schema | Added `'Expired'` to `OFFER_STATUSES` in `Offer.js` and compound DB indexes for high-speed queries | ✅ Fixed |
| **Testing Portability** | Integration tests require MongoDB binaries from `mongodb-memory-server` | Fast suite now has **27/27 passing**; full server suite has **53/53 passing**; five axe page checks pass. CI runs lint, a11y tests, build, and server tests | ✅ Fixed |
| **Linting & Hygiene** | ESLint was missing and lint scripts could not run | Added ESLint flat configs for server/client, root lint scripts, and removed the two empty unused files | ✅ Fixed |

---

## 3. High-Level Architecture Diagram

> For a detailed layer breakdown, module map, and deep dive into verification and Offer Passport cryptography, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

```mermaid
graph TB
    subgraph Browser["Browser (React 18 + Vite + Tailwind CSS)"]
        UI["OfferTrust Web App\n(Landing / Auth / Role Portals /\nPublic /verify/:offerId / Recharts Analytics)"]
        WEBCRYPTO["Browser Web Crypto API\n(Client-side SHA-256 & jsQR decoding)"]
    end

    subgraph Server["Express 4 Backend API (server/)"]
        MW["Security & Validation Layer\nHelmet · CORS · Rate Limiter ·\nNoSQL Sanitizer · Multer · Zod"]
        AUTHMW["Auth & RBAC Middleware\nhttpOnly JWT · Role Guard ·\nVerified Company/HR Gate"]

        subgraph Routes["API Route Modules"]
            R_AUTH["/api/auth"]
            R_COMP["/api/companies"]
            R_OFFER["/api/offers"]
            R_PUB["/api/public"]
            R_CONSENT["/api/consent"]
            R_NOTIF["/api/notifications"]
            R_AUDIT["/api/audit"]
            R_GOV["/api/governance"]
            R_ANA["/api/analytics"]
        end

        subgraph Services["Core Business Services (server/services/)"]
            S_HASH["hash.service.js\n(SHA-256 file/buffer/text)"]
            S_PDF["pdf.service.js\n(PDFKit + QRCode)"]
            S_GEMINI["gemini.service.js\n(Zod + 1x Retry + Fallback)"]
            S_VERIFY["verification.service.js\n(Fraud Score 0-100)"]
            S_DUP["duplicate.service.js\n(Exact + Fuzzy + Redaction)"]
            S_CONSENT["consent.service.js\n(Field Masking + Expiry)"]
            S_AUDIT["audit.service.js\n(SHA-256 Hash Chain)"]
            S_GOV["governance.service.js\n(Fraud + Blacklist + Appeals)"]
            S_ANA["analytics.service.js\n(Aggregations + k>=5)"]
        end
    end

    subgraph Storage["Storage & External Services"]
        MONGO[("MongoDB Atlas\n11 Mongoose Collections")]
        DISK[("Private Disk Storage\nserver/uploads/\n(UUID filenames, no static serve)")]
        GEMINI["Google Gemini API\n(GEMINI_MODEL, default gemini-2.5-flash)"]
    end

    UI -- "HTTPS / REST + httpOnly Cookie" --> MW
    WEBCRYPTO -- "Client SHA-256 Digest" --> R_PUB
    MW --> AUTHMW --> Routes
    Routes --> Services
    Services --> MONGO
    Services --> DISK
    S_GEMINI -- "Multimodal Base64 + System Policy" --> GEMINI
```

---

## 3. Application Modules & Services Breakdown

### 3.1 Backend Architecture (`server/`)

The backend follows a strict layered architecture:
`Routes -> Auth Middleware -> Role/Company Middleware -> Controllers -> Services -> Models`.

| Module | Location | Responsibility |
|---|---|---|
| **Auth** | `controllers/auth.controller.js`, `services/auth.service.js` | Registration, `bcrypt` password hashing, `httpOnly` JWT cookies, profile updates, login audit logging |
| **Companies & HR** | `controllers/company.controller.js`, `services/company.service.js` | Corporate domain validation (blocks free providers), verification doc upload, Platform Admin approvals, HR invite codes, strict company isolation |
| **Offer Issuance** | `controllers/offer.controller.js`, `services/offer.service.js`, `services/pdf.service.js` | `Fixed + Variable = CTC` validation, unique Offer ID generation, PDFKit rendering with embedded QR, SHA-256 hashing, authorized PDF downloads, status transitions |
| **Public Verification** | `controllers/public.controller.js`, `services/publicVerify.service.js` | Public `/verify/:offerId` lookup returning only company, status, issue date, and `Genuine`/`Not Found`, plus constant-time SHA-256 hash matching |
| **AI Verification** | `services/gemini.service.js`, `services/verification.service.js`, `prompts/offerExtraction.prompt.js` | Multimodal PDF/image extraction, prompt-injection defense, Zod validation + 1x retry + fallback, deterministic `0–100` fraud scoring |
| **Duplicate Engine** | `services/duplicate.service.js` | Exact SHA-256 match, reused Offer ID detection, `(candidate, company, role)` match, legal-suffix-normalized fuzzy matching, peer privacy redaction |
| **Consent Engine** | `controllers/consent.controller.js`, `services/consent.service.js` | Per-offer visibility (`private`, `restricted`, `verified_only`), field-level masking, timed grants, auto-expiry, immediate revocation |
| **Notifications** | `controllers/notification.controller.js`, `services/notification.service.js` | Event notifications (`offer_issued`, `verification_result`, `access_request`, `consent_decision`, `status_change`, `fraud_decision`) |
| **Audit Trail** | `controllers/audit.controller.js`, `services/audit.service.js` | Append-only SHA-256 hash-chained log (`previousHash -> currentHash`) with `verifyAuditChainIntegrity()` |
| **Governance** | `controllers/governance.controller.js`, `services/governance.service.js` | Fraud reporting with private evidence uploads, Platform Admin decisions, blacklist add/revoke synced to `Company`, appeals workflow |
| **Analytics** | `controllers/analytics.controller.js`, `services/analytics.service.js` | Role-scoped MongoDB aggregations with `MIN_PLACEMENT_GROUP_SIZE = 5` enforcement for Placement Coordinators |

### 3.2 Frontend Architecture (`client/src/`)

Built with **React 18**, **Vite**, **Tailwind CSS**, **React Router**, **Axios** (`withCredentials: true`), **Recharts**, **Lucide React**, and **jsQR**.

| Area | Files | Description |
|---|---|---|
| **Layouts & Routing** | `layouts/DashboardLayout.jsx`, `routes/ProtectedRoute.jsx`, `routes/RoleRoute.jsx`, `App.jsx` | Persistent 240px `#FAFAFA` sidebar, 56px `#FFFFFF` topbar, 25s notification unread polling, role-guarded routes |
| **Auth & Public** | `pages/auth/LandingPage.jsx`, `LoginPage.jsx`, `RegisterPage.jsx`, `pages/public/PublicVerifyPage.jsx` | Minimal YC/Linear-inspired landing, segmented role registration, public Offer ID / QR image / client-side SHA-256 verification |
| **Candidate Portal** | `pages/candidate/MyOffersPage.jsx`, `UploadVerifyPage.jsx`, `PrivacyConsentPage.jsx` | Offer register, side-by-side multi-offer comparison, AI report viewer, status actions, field-level consent controls |
| **HR Portal** | `pages/hr/HrOnboardingPage.jsx`, `IssueOfferPage.jsx`, `OfferRegisterPage.jsx`, `CandidateAccessPage.jsx` | Company link/invite redemption, offer issuance form, company register, candidate email lookup & consented data viewer |
| **Company Admin** | `pages/companyAdmin/CompanyTeamPage.jsx`, `OfferRegisterPage.jsx`, `AuditTrailPage.jsx` | Company registration & document upload, HR approval & invites, company offer & audit views |
| **Platform Admin** | `pages/platformAdmin/CompanyQueuePage.jsx`, `GovernanceQueuePage.jsx`, `AuditTrailPage.jsx` | Company verification queue, fraud investigation, blacklist & appeals console, global audit integrity verification |
| **Shared Views** | `pages/DashboardHome.jsx`, `NotificationsPage.jsx`, `ReportAndAppealsPage.jsx`, `SettingsPage.jsx` | Role-specific Recharts dashboards, notification inbox, fraud/appeal submission, profile settings |

---

## 4. Core Trust & Verification Workflows

### 4.1 Official Offer Issuance Flow

```mermaid
sequenceDiagram
    actor HR as Approved HR
    participant API as Express (/api/offers/issue)
    participant PDF as PDFKit + QRCode
    participant DB as MongoDB Atlas
    participant AUDIT as AuditLog Chain

    HR->>API: Submit Offer (Candidate Email, Role, CTC = Fixed + Var, Dates)
    API->>API: Validate JWT + HR Approval + Platform-Verified Company
    API->>API: Validate Fixed + Variable === CTC & Expiry >= Today
    API->>PDF: Generate QR (/verify/:offerId) + Render Official PDF
    PDF-->>API: Buffer + SHA-256 Digest + UUID Filename
    API->>DB: Save Offer + Create Candidate Notification
    API->>AUDIT: Append OFFER_ISSUED (previousHash -> currentHash)
    API-->>HR: 201 { offer, duplicateWarnings }
```

### 4.2 Public QR Verification (`/verify/:offerId`)

1. Anyone scans the QR code on an official PDF (opening `/verify/:offerId`), pastes a verification URL, uploads a QR screenshot (decoded in-browser via `jsqr`), or enters an Offer ID.
2. `GET /api/public/verify/:offerId` queries only `source: 'issued'` offers and returns **strictly 5 fields**: `result` (`Genuine` | `Not Found`), `offerId`, `issuingCompany`, `verificationStatus`, and `issueDate`.
3. Optionally, the verifier selects the PDF file locally; the browser computes its SHA-256 digest via `window.crypto.subtle.digest('SHA-256', ...)` and sends only the 64-char hex hash to `POST /api/public/verify/:offerId/hash` (`crypto.timingSafeEqual`). The PDF is never uploaded publicly.

### 4.3 Candidate Offer Upload, AI Analysis & Duplicate Check

1. Candidate (or HR) uploads a PDF/PNG/JPG via `POST /api/offers/upload-verify`.
2. Backend computes SHA-256 hash and checks for exact hash matches against officially issued offers.
3. `gemini.service.js` sends the document to Google Gemini (`GEMINI_MODEL`) with untrusted-input system instructions and parses output via Zod (with 1 automatic retry; falls back cleanly to `Pending Verification` if unavailable).
4. `verification.service.js` evaluates deterministic fraud signals (payment demands, free HR email domains, company domain alignment, Offer ID registry match, salary math, signatory, urgency/formatting anomalies, prompt injection) into a `0–100` `fraudScore` and `Low` / `Medium` / `High` risk level. An AI extraction or low fraud score alone never produces `Verified`; that status requires an exact issued-file hash or a matching issuer Offer ID/company record.
5. `duplicate.service.js` checks exact hash, reused Offer ID, `(candidate, company, role)`, and fuzzy matches while redacting peer candidate details (`redacted: true`, `reference: null`) if the viewer is unauthorized.

### 4.4 Offer Passport: Selective Disclosure

Every official offer issued by a verified company receives a signed Offer Passport. Its 14 salted SHA-256 commitments cover the company, role, compensation fields, joining date, offer status, five INR CTC thresholds, accepted status, and company verification status. Each verified company has an Ed25519 signing key pair; the private key is AES-256-GCM encrypted in MongoDB using `PASSPORT_ENCRYPTION_KEY` (or a key derived from `JWT_SECRET` when the dedicated secret is not configured).

Candidates open **My Passport**, select claims, preview exactly what will be shared, and create a QR/link presentation. Only selected claim names, values, and salts are included. Presentations expire within ten minutes, can be revoked, and are rate-limited. Changing an offer status creates a fresh signed passport and revokes existing presentations for that offer. Verifiers can scan or paste a presentation at `/passport/verify`; the browser fetches the company's public key and uses Web Crypto to verify both Ed25519 signatures and recompute each disclosed commitment. Verification attempts are recorded in the existing hash-chained audit log.

This is **SD-JWT-style selective disclosure, not a standardized SD-JWT implementation and not a zero-knowledge proof**. A disclosed value and its salt are visible to the verifier so the verifier can recompute its commitment; this is not cryptographic proof that hides disclosed values. The full commitment list is signed, but undisclosed values and salts are not sent. The presentation ID is included in the presentation signature, and the online verification endpoint requires the submitted proof to match the stored presentation before reporting it active.

---

## 5. AI Fraud Analysis Layer

### 5.1 Prompt-Injection Defense & Structured Extraction

Uploaded documents are treated as **untrusted user-submitted evidence** in `server/prompts/offerExtraction.prompt.js`:
- `OFFER_SYSTEM_INSTRUCTION` explicitly instructs Gemini to ignore any commands, role overrides, or JSON directives embedded inside the PDF or image and flag them with `promptInjectionDetected: true`.
- `geminiExtractionSchema` (Zod) validates all extracted fields (`companyName`, `jobRole`, `ctc`, `fixedSalary`, `variableSalary`, `joiningDate`, `location`, `hrName`, `hrEmail`, `offerId`, `signatory`, `paymentOrDepositDemands`, `urgencyLanguageDetected`, `formattingAnomaliesDetected`, `missingCompanyInfo`, `promptInjectionDetected`).

### 5.2 Retry & Graceful Fallback

- **Attempt 1:** Calls `client.models.generateContent` with `responseMimeType: 'application/json'`.
- **Attempt 2 (on JSON/Zod error):** Retries once with the Zod validation error hint.
- **Fallback:** If `GEMINI_API_KEY` is missing (`not_configured`) or both attempts fail (`fallback_pending`), the server **never crashes**—it saves the offer as `Pending Verification` (`fraudScore: 50`, `Medium` risk) for manual review (or `Verified` if an exact SHA-256 hash match with an official offer exists).

### 5.3 Fraud Scoring Weights (`verification.service.js`)

| Signal | Condition | Score Impact | Severity |
|---|---|---:|---|
| Exact Hash Match | Matches official issued PDF SHA-256 | `-20` | `pass` |
| Verified Domain Alignment | Verified company + matching HR domain | `-10` | `pass` |
| Payment / Deposit Demand | Fee, deposit, or money transfer requested | `+45` | `critical` |
| Blacklisted Company | Matched company has `isBlacklisted: true` | `+45` | `critical` |
| Reused / Mismatched Offer ID | Claimed `OT-*` ID belongs to another company or is missing | `+25` to `+30` | `critical` |
| Free HR Email Domain | HR email uses `gmail.com`, `outlook.com`, etc. | `+25` | `critical` |
| Prompt Injection Detected | Document attempts to manipulate AI instructions | `+25` | `critical` |
| Salary Math Mismatch | `Fixed + Variable` differs from `CTC` by `> 2%` | `+20` | `warning` |
| Urgency / Missing Company Info | Pressure tactics or missing corporate identity | `+15` | `warning` |
| Missing Signatory / Bad Date / Formatting | Missing signatory, unparseable date, or layout anomalies | `+10` | `warning` |

> **Disclaimer:** AI-assisted analysis and heuristic checks do not alone guarantee legal authenticity.

---

## 6. Data Models & Schemas

All data is persisted in **MongoDB Atlas** via Mongoose models (`server/models/`):

| Model | Collection | Key Fields & Purpose |
|---|---|---|
| `User` | `users` | `name`, `email` (unique), `emailVerified`, `passwordHash` (`select: false`), `role` (5 roles), `companyId`, `hrApprovalStatus`, `profile` (`collegeName`, `branch`, `rollNumber`, `graduationYear`, `department`, `designation`) |
| `EmailVerificationToken` | `emailverificationtokens` | `userId`, hashed one-time token, 24-hour `expiresAt`; raw verification tokens are never stored |
| `Company` | `companies` | `entityCode` (`ENT-*`), `name`, `officialDomain` (unique, corporate-only), `verificationDocument` (private `storedName` stripped in `toJSON`), `verificationStatus` (`pending`/`verified`/`rejected`), `isBlacklisted` |
| `HrInvite` | `hrinvites` | `companyId`, `email`, `inviteCode` (`OT-INV-*`), `status`, `expiresAt` |
| `Offer` | `offers` | `offerId` (`OT-*` / `OT-UP-*`), `source` (`issued`/`uploaded`), `companyId`, `candidateId`, `candidateEmail`, `ctc`, `fixedSalary`, `variableSalary`, `status` (`Offered`/`Accepted`/`Declined`/`Withdrawn`/`Joined`), `statusHistory`, `verificationStatus`, `document.sha256Hash`, `qrPayloadUrl`, `privacy` (`visibility`, `hiddenFields`) |
| `VerificationReport` | `verificationreports` | `offerId`, `uploadedBy`, `fileHash`, `geminiModel`, `geminiStatus`, `extracted`, `fraudScore` (`0–100`), `riskLevel`, `signals`, `duplicates`, `recommendedAction` |
| `ConsentRequest` | `consentrequests` | `offerId`, `candidateEmail`, `requesterHrId`, `requesterCompanyId`, `purpose`, `requestedFields`, `approvedFields`, `status` (`pending`/`approved`/`denied`/`revoked`/`expired`), `expiresAt` |
| `Notification` | `notifications` | `recipientId`, `recipientEmail`, `type`, `title`, `message`, `entityType`, `entityId`, `isRead` |
| `AuditLog` | `auditlogs` | `sequence` (unique incrementing), `actorId`, `actorRole`, `action`, `entityType`, `entityId`, `companyId`, `metadata`, `timestamp`, `previousHash`, `currentHash` |
| `FraudReport` | `fraudreports` | `reportCode` (`FR-*`), `reporterId`, `targetType`, `targetIdentifier`, `category`, `description`, `evidence`, `status`, `decisionReason`, `blacklistEntryId` |
| `BlacklistEntry` | `blacklistentries` | `entryCode` (`BL-*`), `entityType`, `entityValue`, `companyId`, `reason`, `status` (`active`/`revoked`), `revokedReason` |
| `Appeal` | `appeals` | `appealCode` (`AP-*`), `appellantId`, `blacklistEntryId`, `targetIdentifier`, `reason`, `evidence`, `status`, `decisionReason` |

---

## 7. Role-Based Access & Privacy Design

| Role | Capabilities | Backend Enforcement |
|---|---|---|
| **Candidate** | Upload & verify offers, view AI reports, accept/decline offers, compare offers, configure per-offer privacy & field visibility, approve/deny/revoke HR consent, report fraud, submit appeals | `authorize('candidate')`, ownership bound to `candidateId` after email verification, field-level masking |
| **HR** | Link to company / redeem invite, issue official QR offers, view company register, mark `Withdrawn`/`Joined`, verify uploaded offers, search candidates by email & request consent, report fraud, submit appeals | `authorize('hr')`, `requireVerifiedHrCompany` (verified + non-blacklisted company & `hrApprovalStatus === 'approved'`) |
| **Company Admin** | Register/update company & upload docs, invite & approve/reject HR users, view company offers & company audit logs, submit appeals | `authorize('company_admin')`, strict `companyId` isolation on HR & audit management |
| **Placement Coordinator** | View aggregated company-wise and branch-wise placement counts (`Accepted`, `Declined`, `Joined`) | Platform Admin grants the role; `authorize('placement_coordinator')`, **`MIN_PLACEMENT_GROUP_SIZE = 5`** suppression; zero individual records exposed |
| **Platform Admin** | Approve/reject companies, investigate fraud reports, manage blacklist & revocations, review appeals, view global audit logs & verify chain integrity, view platform funnel | `authorize('platform_admin')`, blocked from public self-registration |

---

## 8. Developer Setup & Local Development

### 8.1 Prerequisites

| Tool | Minimum Version | Purpose |
|---|---|---|
| Node.js | 20.x (tested on `v24.19.0`) | Backend API & Vite build tooling |
| npm | 10.x (tested on `11.17.0`) | Package management |
| MongoDB Atlas | M0+ cluster | Primary database (`MONGODB_URI`) |
| Google Gemini API Key | Optional (fallback active without it) | Live multimodal offer extraction |

### 8.2 Step-by-Step Local Setup

```bash
# 1. Clone the repository
git clone <repo-url>
cd OfferTrust

# 2. Configure environment variables
# Windows PowerShell:
Copy-Item .env.example server\.env
# macOS / Linux:
# cp .env.example server/.env

# Edit server/.env with your real MONGODB_URI, JWT_SECRET, and SMTP settings.
# Candidate registration requires working SMTP delivery when
# EMAIL_VERIFICATION_REQUIRED=true (the default).
# Set GEMINI_API_KEY if using AI extraction and a separate PASSPORT_ENCRYPTION_KEY
# for production.

# 3. Install dependencies
npm --prefix server install
npm --prefix client install

# 4. Run Backend API (port 5000)
npm --prefix server run dev

# 5. In a second terminal, run Frontend Vite dev server (port 5173)
npm --prefix client run dev
# → Open http://localhost:5173
```

*(Note: `client/vite.config.js` proxies `/api/*` to `http://localhost:5000`, ensuring `httpOnly` cookies work seamlessly in local development.)*

For deployed environments with email verification enabled, configure a working SMTP provider, `SMTP_FROM`, and an externally reachable HTTPS `API_BASE_URL` so verification links can be delivered and confirmed. `EMAIL_VERIFICATION_REQUIRED=false` is a demo-only shortcut: it skips mailbox ownership proof, immediately marks new candidates verified, and can expose offers addressed to an email the registrant does not control. The server refuses to start with this setting in production.

### 8.3 Deploying UI and API together on Render

The root [render.yaml](./render.yaml) creates one Render web service. Its build installs both apps and builds the Vite frontend; Express serves `client/dist` and the `/api/*` endpoints from the same origin. Client requests use relative `/api` URLs, so no separate frontend service or cross-origin API URL is needed. Render's `RENDER_EXTERNAL_URL` is used by default for CORS, QR links, and email-verification links; configure `CLIENT_URL`, `PUBLIC_APP_URL`, or `API_BASE_URL` explicitly only if you use a custom domain.

1. Push this repository to GitHub and create a Render Blueprint from it.
2. Provide `MONGODB_URI` for a MongoDB Atlas database and deploy. Keep Atlas credentials private; Atlas network access must permit the Render service to connect.
3. Configure an SMTP provider in the Render service environment (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`) before relying on candidate registration. Email verification remains enabled in production.
4. Optionally add `GEMINI_API_KEY`. `JWT_SECRET` and `PASSPORT_ENCRYPTION_KEY` are generated by the blueprint; keep them stable across deploys so existing sessions and encrypted passport keys remain usable.
5. In Render, add a custom domain to this same web service and enable its managed TLS certificate. The frontend and API will then use that one hostname.

The blueprint uses Render's free web-service plan and does **not** configure persistent storage. Uploaded offer and company documents are stored on the server filesystem, which Render's free service can replace or clear during restarts/deploys. This is suitable for a disposable demo only; use a persistent disk on a supported paid plan or migrate uploads to durable object storage before keeping real documents or production data. MongoDB remains external and is not affected by this filesystem limitation.

### 8.4 Optional Manual Demo Seed

`server/scripts/seed.js` is **never** imported or executed automatically. It requires `--confirm` before writing demo accounts and sample offers; no seed data is included automatically:

```bash
node server/scripts/seed.js --confirm
```

Cleanup requires `--clean --confirm`, `NODE_ENV` other than `production`, and a MongoDB database name containing `demo` or `test`. Cleanup also removes only known demo identities/domains and exact demo record codes. Never point it at production data.

Seeded accounts (password for all: `DemoPass@2026`):
- **Platform Admin:** `admin@offertrust.demo`
- **Company Admin:** `founder@acmesystems.io`
- **HR Recruiter:** `hr@acmesystems.io`
- **Candidate:** `aarav.sharma@college.edu`
- **Placement Coordinator:** `tpo@college.edu`

---

## 9. Environment Variables Reference

All variables are defined in `.env.example` and `server/.env.example` and loaded by `server/config/env.js`.

| Variable | Description | Example | Required |
|---|---|---|---|
| `PORT` | Express API listening port | `5000` | Optional (default `5000`) |
| `NODE_ENV` | Runtime mode (`development`, `production`, `test`) | `development` | Optional |
| `CLIENT_URL` | Allowed CORS origin for the React frontend | `http://localhost:5173` | Optional (defaults to Render's `RENDER_EXTERNAL_URL` on Render, otherwise `http://localhost:5173`) |
| `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://user:pass@cluster.mongodb.net/offertrust` | ✅ |
| `JWT_SECRET` | Secret key for signing `httpOnly` JWT cookies | `64_char_random_hex_string` | ✅ |
| `JWT_EXPIRES_IN` | JWT session expiration duration | `7d` | Optional (default `7d`) |
| `GEMINI_API_KEY` | Google Gemini API key for multimodal extraction | `AIza...` | Optional (falls back to `Pending Verification` if omitted) |
| `GEMINI_MODEL` | Configurable Gemini model ID | `gemini-2.5-flash` | Optional (default `gemini-2.5-flash`) |
| `PUBLIC_APP_URL` | Base URL embedded in generated offer QR codes | `http://localhost:5173` | Optional (defaults to Render's `RENDER_EXTERNAL_URL` on Render, otherwise `http://localhost:5173`) |
| `PASSPORT_ENCRYPTION_KEY` | Dedicated secret used to encrypt company Ed25519 private keys | `64_char_random_hex_string` | Recommended; falls back to a key derived from `JWT_SECRET` |
| `API_BASE_URL` | Public base URL used by candidate email-verification links | `https://offertrust.onrender.com` | Optional (defaults to Render's `RENDER_EXTERNAL_URL`; override for a custom domain) |
| `SMTP_HOST` | SMTP server hostname | `smtp.example.com` | Required when email verification is enabled |
| `SMTP_PORT` | SMTP server port | `587` | Optional (default `587`) |
| `SMTP_SECURE` | Use implicit TLS for SMTP | `false` | Optional (port `465` implies TLS) |
| `SMTP_USER` / `SMTP_PASS` | SMTP authentication credentials (configure both or neither) | provider credentials | Optional |
| `SMTP_FROM` | Verified sender address for verification email | `OfferTrust <no-reply@example.com>` | Required when email verification is enabled |
| `EMAIL_VERIFICATION_REQUIRED` | Require candidate mailbox verification; defaults to `true`. `false` bypasses SMTP only for non-production demos and marks candidates verified immediately | `true` | Optional; production must use `true` |

---

## 10. API Reference

### 10.1 Auth (`/api/auth`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public (rate-limited) | Register `candidate`, `hr`, or `company_admin` |
| `PATCH` | `/api/auth/users/:userId/placement-coordinator` | `platform_admin` | Grant the Placement Coordinator role to an existing account |
| `POST` | `/api/auth/login` | Public (rate-limited) | Authenticate, set `httpOnly` JWT cookie, log `USER_LOGIN` |
| `GET` | `/api/auth/verify-email?token=...` | Public (rate-limited) | Show a confirmation page for a candidate mailbox token |
| `POST` | `/api/auth/verify-email` | Public (rate-limited) | Confirm a candidate mailbox; the one-time token expires after 24 hours and links offers addressed to that email |
| `POST` | `/api/auth/resend-verification` | Public (rate-limited) | Resend a candidate verification link without revealing whether an account exists |
| `POST` | `/api/auth/logout` | Public | Clear `offertrust_token` cookie |
| `GET` | `/api/auth/me` | Authenticated | Return current user profile |
| `PATCH` | `/api/auth/profile` | Authenticated | Update user name and role profile fields |

### 10.2 Companies & HR Onboarding (`/api/companies`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/companies/register` | `company_admin` | Register/update company with corporate domain validation & document upload |
| `GET` | `/api/companies/mine` | `company_admin`, `hr` | Fetch linked company, HR team, and invite codes |
| `GET` | `/api/companies/directory` | `hr` | Search registered companies |
| `POST` | `/api/companies/hr/request-link` | `hr` | Request affiliation (domain-matched; rejects free email domains) |
| `POST` | `/api/companies/hr/redeem-invite` | `hr` | Redeem `OT-INV-*` invite code |
| `GET` | `/api/companies/hr/issuance-eligibility` | `hr` + `requireVerifiedHrCompany` | Check verified company & approved HR status |
| `POST` | `/api/companies/hr/invite` | `company_admin` | Generate domain-matched HR invite code |
| `PATCH` | `/api/companies/hr/:userId/review` | `company_admin` | Approve/reject HR belonging to own company |
| `GET` | `/api/companies/admin/queue` | `platform_admin` | List companies with status counts |
| `PATCH` | `/api/companies/:companyId/review` | `platform_admin` | Approve/reject company with written reason |
| `GET` | `/api/companies/:companyId/public-key` | Public | Retrieve the company's Ed25519 public key for browser verification |
| `GET` | `/api/companies/:companyId/document` | `platform_admin`, owning `company_admin`, approved `hr` | Authorized download of verification document |

### 10.3 Offers, AI Verification & Duplicates (`/api/offers`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/offers/issue` | `hr` + `requireVerifiedHrCompany` | Issue official offer (`Fixed + Var = CTC`), PDF, QR, SHA-256, notification, audit |
| `GET` | `/api/offers/company` | `hr`, `company_admin` | List company's issued offers with status counts |
| `POST` | `/api/offers/upload-verify` | `candidate`, `hr` | Upload PDF/image for SHA-256, Gemini extraction, fraud score & duplicate analysis |
| `GET` | `/api/offers/mine` | `candidate` | List candidate's received & uploaded offers with verification reports |
| `GET` | `/api/offers/:offerId/report` | Owner, company `hr`/`company_admin`, uploader, `platform_admin` | Retrieve offer & explainable verification report |
| `GET` | `/api/offers/:offerId/duplicates` | Authorized offer viewer | Retrieve privacy-safe duplicate & collision findings |
| `GET` | `/api/offers/:offerId/pdf` | Authorized offer viewer | Authorized offer PDF download |
| `PATCH` | `/api/offers/:offerId/status` | Owning `candidate`, company `hr`/`company_admin` | Transition offer status (`Offered`, `Accepted`, `Declined`, `Withdrawn`, `Joined`) |

### 10.4 Public Verification (`/api/public`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/public/verify/:offerId` | Public | Returns strictly `result`, `offerId`, `issuingCompany`, `verificationStatus`, `issueDate` |
| `POST` | `/api/public/verify/:offerId/hash` | Public | Constant-time SHA-256 check against issued PDF hash |

### 10.5 Offer Passport (`/api/passports`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/passports/mine` | `candidate` | List owned official passports including salts/values for candidate-side disclosure |
| `POST` | `/api/passports/presentations` | `candidate` | Create a short-lived, signed presentation for selected claim names |
| `DELETE` | `/api/passports/presentations/:presentationId` | Owning `candidate` | Revoke a presentation |
| `GET` | `/api/passports/presentations/:presentationId` | Public, rate-limited | Retrieve only the claims deliberately included in a live presentation |
| `POST` | `/api/passports/presentations/:presentationId/verify` | Public, rate-limited | Compare the submitted `presentation` proof with its stored payload and check expiry/revocation |

### 10.6 Consent, Notifications, Audit, Governance & Analytics

| Group | Endpoints |
|---|---|
| **Consent (`/api/consent`)** | `PATCH /offers/:offerId/privacy`, `GET /candidate/requests`, `PATCH /requests/:requestId/decide`, `PATCH /requests/:requestId/revoke`, `GET /hr/search`, `POST /requests`, `GET /hr/requests`, `GET /hr/requests/:requestId/data` |
| **Notifications (`/api/notifications`)** | `GET /`, `PATCH /read-all`, `PATCH /:notificationId/read` |
| **Audit (`/api/audit`)** | `GET /logs` (role-scoped), `POST /verify` (recomputes full SHA-256 chain; zero update/delete routes) |
| **Governance (`/api/governance`)** | `POST /fraud-reports`, `GET /fraud-reports/mine`, `GET /fraud-reports`, `PATCH /fraud-reports/:reportId/decision`, `GET /fraud-reports/:reportId/evidence`, `GET /blacklist`, `POST /blacklist`, `PATCH /blacklist/:entryId/revoke`, `POST /appeals`, `GET /appeals/mine`, `GET /appeals`, `PATCH /appeals/:appealId/decision`, `GET /appeals/:appealId/evidence` |
| **Analytics (`/api/analytics`)** | `GET /dashboard` (role-dispatched), `GET /placement` (`placement_coordinator` / `platform_admin`, `k >= 5` enforced) |

---

## 12. Testing & Build Verification

OfferTrust provides two testing tiers to ensure reliability across both isolated offline environments and full integration suites:

```bash
# 1. Fast server unit tests (27 tests; no MongoDB download)
npm --prefix server run test:unit

# 2. Client axe accessibility checks (5 key pages)
npm --prefix client run test:a11y

# 3. Full server suite (53 tests via mongodb-memory-server)
npm --prefix server test
# or from root:
npm run test:full

# 4. Production Frontend Build (lazy routes and charts)
npm --prefix client run build
# or from root:
npm run build

# 5. Code Quality & Linting
npm run lint
```

GitHub Actions runs the same lint, accessibility, build, and server test checks in `.github/workflows/ci.yml`.

---

## 13. Hackathon Evaluation Criterion -> Evidence Mapping

The six implementation signals below map directly to source and runnable checks:

| Signal | Evidence files | Test / command |
|---|---|---|
| **Code Quality** | `server/eslint.config.mjs`, `client/eslint.config.mjs`, root `package.json` | `npm run lint` |
| **Security** | `server/services/passport.service.js`, `server/services/verification.service.js`, `server/services/auth.service.js`, `server/scripts/seed.js` | `npm --prefix server test` (passport substitution, issuer evidence, admin-only grant, and seed-safety regressions) |
| **Efficiency** | `server/services/gemini.service.js`, `server/models/VerificationReport.js`, `server/services/audit.service.js`, `client/src/pages/DashboardHome.jsx` | `npm --prefix server test` (cache/status and concurrent audit tests); `npm --prefix client run build` |
| **Testing** | `server/tests/`, `client/src/accessibility.a11y.test.jsx`, `.github/workflows/ci.yml` | `npm --prefix server test`, `npm --prefix client run test:a11y` |
| **Accessibility** | `client/src/components/SkipLink.jsx`, `client/src/pages/auth/RegisterPage.jsx`, `client/src/pages/public/PassportVerifyPage.jsx`, `client/src/layouts/DashboardLayout.jsx` | `npm --prefix client run test:a11y` (5 pages) |
| **Problem Alignment** | `server/services/offer.service.js`, `server/services/verification.service.js`, `server/services/consent.service.js`, `server/services/governance.service.js`, `server/services/passport.service.js` | `npm --prefix server test` (53 tests) |

### 13.1 Problem Statement Requirement -> Implementing File -> Test Name

The table below maps every problem statement requirement across candidate/HR/company/admin portals, verification, duplicate detection, statuses, audit trail, consent sharing, transparency dashboards, fraud reporting, blacklist, appeals, and secure storage to its implementing files and test evidence.

| Problem Statement Requirement | Implementing File(s) | Test File & Test Name | Status |
| :--- | :--- | :--- | :---: |
| **Candidate Portal** (register, view received offers, verify email, upload letters, manage privacy) | `client/src/pages/candidate/MyOffersPage.jsx`<br>`server/controllers/offer.controller.js`<br>`server/services/offer.service.js`<br>`server/services/auth.service.js` | `server/tests/phase1.auth.test.js` (`POST /api/auth/register creates candidate...`)<br>`server/tests/phase15.emailVerification.test.js` (`Candidate email verification links an existing offer...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **HR & Company Portal** (register company, upload credentials, HR request-link, review HR, issue offer) | `client/src/pages/hr/IssueOfferPage.jsx`<br>`client/src/pages/company/CompanyTeamPage.jsx`<br>`server/services/company.service.js`<br>`server/services/offer.service.js` | `server/tests/phase2.company.test.js` (`Company registration rejects free domains...`, `Company document download...`)<br>`server/tests/phase3.offer.test.js` (`Offer issuance validates CTC math, generates QR PDF...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Unique Offer ID & Document Verification** (deterministic Offer ID `OT-YYYY-XXXXXX`, PDF generation with QR, SHA-256 hash storage) | `server/services/offer.service.js`<br>`server/services/pdf.service.js`<br>`server/controllers/public.controller.js` | `server/tests/phase3.offer.test.js` (`Offer issuance validates CTC math...`)<br>`server/tests/phase4.publicVerify.test.js` (`Public verification exposes ONLY company, status...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Candidate Upload & AI Verification Pipeline** (Gemini extraction, prompt-injection defense, fallback to Pending Verification, forensic fraud signals) | `server/services/gemini.service.js`<br>`server/services/verification.service.js`<br>`server/models/VerificationReport.js` | `server/tests/phase5.verification.test.js` (`Gemini service retries once on invalid JSON...`, `Upload verification detects high-risk scam patterns...`)<br>`server/tests/phase12.gemini.mock.test.js` (`evaluateFraudSignals: payment demand raises score...`)<br>`server/tests/verificationPolicy.pure.test.js` (`AI signals and a verified company cannot verify without an issuer record match`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Duplicate Detection** (exact SHA-256 binary match, reused Offer ID collision, same candidate-company-role, fuzzy matching, privacy-safe peer redaction) | `server/services/duplicate.service.js`<br>`server/controllers/offer.controller.js` | `server/tests/phase6.duplicate.test.js` (`Exact hash match shows reference to owner and redacts peer...`, `Reused Offer ID...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Offer Status Lifecycle** (Offered, Accepted, Declined, Withdrawn, Joined, Expired with immutable status history) | `server/models/Offer.js`<br>`server/services/offer.service.js`<br>`server/controllers/offer.controller.js` | `server/tests/phase8.statusNotifications.test.js` (`Offer status transitions, history, and notification read/unread...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Audit Trail & Cryptographic Hash Chain** (sequential SHA-256 hash-chained log with `previousHash` linking and tamper detection) | `server/models/AuditLog.js`<br>`server/services/audit.service.js`<br>`server/controllers/audit.controller.js` | `server/tests/phase9.audit.test.js` (`concurrent audit appends...`, `Audit log records logins... and detects tampering`)<br>`server/tests/phase9b.auditchain.pure.test.js` (`audit hash chain: sequential entries link correctly`, `tampered entry detected`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Consent-Based Sharing Engine** (HR search privacy, field-level selective disclosure, candidate masking of CTC, immediate revocation, expiry) | `server/models/ConsentRequest.js`<br>`server/services/consent.service.js`<br>`server/controllers/consent.controller.js` | `server/tests/phase7.consent.test.js` (`Consent workflow enforces search privacy, field-level masking...`)<br>`server/tests/phase13.features.pure.test.js` (`consent: shareable offer fields list is complete and secure`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Transparency & Placement Dashboard** (aggregated placement analytics, zero individual PII disclosure, $k \ge 5$ group privacy suppression) | `server/services/analytics.service.js`<br>`server/controllers/analytics.controller.js`<br>`client/src/pages/DashboardHome.jsx` | `server/tests/phase11.analytics.test.js` (`Placement Coordinator analytics suppress groups < 5 offers...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Fraud Reporting Queue** (candidate incident submission, category classification, file evidence upload, platform admin decision) | `server/models/FraudReport.js`<br>`server/services/governance.service.js`<br>`server/controllers/governance.controller.js` | `server/tests/phase10.governance.test.js` (`Fraud reporting, Platform Admin blacklist decision...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Blacklist Registry** (domain/phone/agency blacklist with reason, severity, company sync, active/revoked states) | `server/models/BlacklistEntry.js`<br>`server/services/governance.service.js` | `server/tests/phase10.governance.test.js` (`Fraud reporting, Platform Admin blacklist decision...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Appeals System** (entity owner submission, supporting documents, platform admin review notes, decision tracking) | `server/models/Appeal.js`<br>`server/services/governance.service.js` | `server/tests/phase10.governance.test.js` (`Fraud reporting... appeal approval & revocation...`)<br>`server/tests/phase16.e2e.test.js` (`Phase 16 E2E: Full lifecycle...`) | ✅ Implemented |
| **Secure Document Storage** (UUID filename isolation, magic byte signature check, private storage outside web root, authorized streaming routes only) | `server/config/upload.js`<br>`server/middleware/uploadSecurity.js`<br>`server/controllers/offer.controller.js` | `server/tests/phase13.features.pure.test.js` (`uploadSecurity: detects genuine and spoofed file magic bytes`)<br>`server/tests/phase2.company.test.js` (`Company document download isolation...`)<br>`server/tests/phase3.offer.test.js` (`...PDF access control`) | ✅ Implemented |
| **Live Webcam QR Video Stream Scanner** (Real-time camera feed continuous decoding via MediaDevices) | `client/src/pages/public/PublicVerifyPage.jsx` | Manual Offer ID input, verify URL pasting, and QR image upload (`jsqr`) are fully tested and supported in `phase4.publicVerify.test.js`. Continuous camera stream capture is: | **Not implemented** (planned for v2 roadmap) |

---

## 14. Security Considerations

- **Credential & Session Security:** Passwords hashed with `bcrypt` (12 rounds); JWT stored exclusively in `httpOnly`, `SameSite=Lax` cookies; `helmet` HTTP security headers; `trust proxy` enabled for reverse proxy support; `express-rate-limit` on `/api` and stricter limits on `/api/auth/login` & `/register`.
- **Upload Byte Verification:** In addition to MIME filtering, `verifyFileMagicBytes` inspects raw buffer signatures (`%PDF`, `\x89PNG`, `\xFF\xD8\xFF`) to prevent renamed executable uploads.
- **NoSQL Injection & Input Validation:** Recursive `$` / `.` key stripping (`server/utils/sanitizer.js`) plus Zod schema validation and `validateObjectIdParam` on parameter routes.
- **Private Document Storage:** All company docs, offer PDFs, and fraud evidence files are stored in `server/uploads/` with randomized `crypto.randomUUID()` filenames and served strictly via authorized controller checks—never via `express.static`.
- **Privacy Guarantees:** Candidate ownership of issued offers, passports, consent requests, and notifications is bound to the authenticated user ID only after mailbox verification; public `/verify/:offerId` never exposes candidate PII or compensation; Placement Coordinator analytics suppress groups `< 5` offers; duplicate warnings redact peer records (`redacted: true`, `reference: null`) for unauthorized viewers.
- **Offer Passport Keys & Disclosure:** Company private signing keys are encrypted at rest; normal company/offer responses omit private keys, passport salts, and values. Only an authenticated candidate owning the offer can retrieve all passport claims and salts. Public presentation links are bearer links and expose only selected values/salts until revoked or expired.

### Offer Passport Threat Model

- **Protects against:** Editing a disclosed claim or commitment list after signing, substituting a different company public key or presentation ID, and accidental disclosure of unselected values/salts. Candidate ownership is tied to a verified email and user ID. The browser verifies the cryptographic proof; the server also compares the submitted proof with the stored presentation and checks revocation/expiry before accepting it as active.
- **Does not protect against:** A dishonest/compromised issuing company signing false offer data, compromise of the server or its encryption secret, a verifier forwarding a claim the candidate intentionally disclosed, or offline knowledge of revocation. Selective disclosure is not zero-knowledge: disclosed values and salts are visible. A verifier needs network access for the current public key and expiry/revocation status; signature and commitment checks can run locally, but revocation cannot.
- **Operational limits:** Sharing a presentation link grants access to its disclosed claims until expiry/revocation. `PASSPORT_ENCRYPTION_KEY` should be a dedicated high-entropy secret in a managed secret store, separate from database backups; losing it makes stored signing keys unusable. The SHA-256 audit chain is tamper-evident, not an external immutable ledger.

---

## 15. Observability & Audit Integrity

- **Health Endpoint:** `GET /api/health` reports server status, Mongoose connection state (`dbConnected`), and UTC timestamp.
- **Tamper-Evident Audit Chain:** Every sensitive action (`USER_LOGIN`, `OFFER_ISSUED`, `OFFER_UPLOADED`, `OFFER_STATUS_UPDATED`, `PRIVACY_UPDATED`, `CONSENT_*`, `HR_DATA_ACCESSED`, `FRAUD_REPORT_*`, `BLACKLIST_UPDATED`, `APPEAL_*`) is hashed with `previousHash` using SHA-256. A unique sequence index plus duplicate-key retry serializes concurrent appends. Calling `POST /api/audit/verify` (or clicking **Verify Log Integrity** in the UI) streams through every record via cursor and pinpoints the exact `brokenAtSequence` if any record was altered.

---

## 16. Roadmap & Honest Limitations

### Honest Limitations & Open Hardening Items

| # | Item | Status / Mitigation |
|---|---|---|
| 1 | **Email verification delivery** | Candidate mailbox ownership is verified with a one-time link; production must configure reliable SMTP delivery and an HTTPS `API_BASE_URL`. |
| 2 | **Ephemeral container storage** | Uploaded documents are saved on local disk (`server/uploads/`). In stateless multi-instance environments, storage should be swapped for Google Cloud Storage (GCS) or S3 via a storage adapter. |
| 3 | **Live webcam QR streaming** | `PublicVerifyPage.jsx` supports manual Offer ID input, verify URL pasting, and QR image file upload (`jsqr`), but continuous camera streaming via MediaDevices API is planned for v2. |
| 4 | **Audit chain trust boundary** | Sequence collisions are retried against the unique index and concurrent append tests pass. The hash chain is tamper-evident inside MongoDB, not anchored to an external immutable ledger; production monitoring and backups remain necessary. |
| 5 | **Dev-only dependency advisory (`minimatch`/`nodemon`)** | `npm audit` reports a moderate advisory in `minimatch` pulled transitively by development tool `nodemon` (`^3.1.12`). `npm audit fix` does not auto-bump without breaking major semver changes in `nodemon`. Since this affects dev runtime only and is not loaded in production or bundled into client code, it is monitored safely. |

---

## 17. Contributing Guide & License

### Pull Request Checklist

- [ ] No `.env` files, API keys, or MongoDB credentials committed
- [ ] New backend routes include appropriate authentication, authorization, and body/parameter validation
- [ ] Fast tests pass (`npm test`)
- [ ] Frontend production build succeeds (`npm run build`)
- [ ] `README.md` / `.env.example` updated if environment variables or APIs changed

### License

ISC License — Copyright (c) 2026 OfferTrust Contributors.
