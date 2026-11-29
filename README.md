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
![Tests](https://img.shields.io/badge/Tests-19%2F19_Passing-16A34A)
![License](https://img.shields.io/badge/license-ISC-blue)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [High-Level Architecture Diagram](#2-high-level-architecture-diagram)
3. [Application Modules & Services Breakdown](#3-application-modules--services-breakdown)
4. [Core Trust & Verification Workflows](#4-core-trust--verification-workflows)
5. [AI Fraud Analysis Layer](#5-ai-fraud-analysis-layer)
6. [Data Models & Schemas](#6-data-models--schemas)
7. [Role-Based Access & Privacy Design](#7-role-based-access--privacy-design)
8. [Developer Setup & Local Development](#8-developer-setup--local-development)
9. [Environment Variables Reference](#9-environment-variables-reference)
10. [API Reference](#10-api-reference)
11. [Testing & Build Verification](#11-testing--build-verification)
12. [Security Considerations](#12-security-considerations)
13. [Observability & Audit Integrity](#13-observability--audit-integrity)
14. [Roadmap & Known Limitations](#14-roadmap--known-limitations)
15. [Contributing Guide](#15-contributing-guide)
16. [License](#16-license)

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

## 2. High-Level Architecture Diagram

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
4. `verification.service.js` evaluates deterministic fraud signals (payment demands, free HR email domains, company domain alignment, Offer ID registry match, salary math, signatory, urgency/formatting anomalies, prompt injection) into a `0–100` `fraudScore` and `Low` / `Medium` / `High` risk level.
5. `duplicate.service.js` checks exact hash, reused Offer ID, `(candidate, company, role)`, and fuzzy matches while redacting peer candidate details (`redacted: true`, `reference: null`) if the viewer is unauthorized.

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

All data is persisted in **MongoDB Atlas** via 11 Mongoose models (`server/models/`):

| Model | Collection | Key Fields & Purpose |
|---|---|---|
| `User` | `users` | `name`, `email` (unique), `passwordHash` (`select: false`), `role` (5 roles), `companyId`, `hrApprovalStatus`, `profile` (`collegeName`, `branch`, `rollNumber`, `graduationYear`, `department`, `designation`) |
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
| **Candidate** | Upload & verify offers, view AI reports, accept/decline offers, compare offers, configure per-offer privacy & field visibility, approve/deny/revoke HR consent, report fraud, submit appeals | `authorize('candidate')`, owner checks via `candidateId` / `candidateEmail`, field-level masking |
| **HR** | Link to company / redeem invite, issue official QR offers, view company register, mark `Withdrawn`/`Joined`, verify uploaded offers, search candidates by email & request consent, report fraud, submit appeals | `authorize('hr')`, `requireVerifiedHrCompany` (verified + non-blacklisted company & `hrApprovalStatus === 'approved'`) |
| **Company Admin** | Register/update company & upload docs, invite & approve/reject HR users, view company offers & company audit logs, submit appeals | `authorize('company_admin')`, strict `companyId` isolation on HR & audit management |
| **Placement Coordinator** | View aggregated company-wise and branch-wise placement counts (`Accepted`, `Declined`, `Joined`) | `authorize('placement_coordinator')`, **`MIN_PLACEMENT_GROUP_SIZE = 5`** suppression; zero individual records exposed |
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

# Edit server/.env with your real MONGODB_URI, JWT_SECRET, and GEMINI_API_KEY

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

### 8.3 Optional Manual Demo Seed

`server/scripts/seed.js` is **never** imported or executed automatically by the application. To populate demo accounts for all 5 roles and a sample verified offer (`OT-2026-849201`):

```bash
node server/scripts/seed.js
```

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
| `CLIENT_URL` | Allowed CORS origin for the React frontend | `http://localhost:5173` | Optional (default `http://localhost:5173`) |
| `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://user:pass@cluster.mongodb.net/offertrust` | ✅ |
| `JWT_SECRET` | Secret key for signing `httpOnly` JWT cookies | `64_char_random_hex_string` | ✅ |
| `JWT_EXPIRES_IN` | JWT session expiration duration | `7d` | Optional (default `7d`) |
| `GEMINI_API_KEY` | Google Gemini API key for multimodal extraction | `AIza...` | Optional (falls back to `Pending Verification` if omitted) |
| `GEMINI_MODEL` | Configurable Gemini model ID | `gemini-2.5-flash` | Optional (default `gemini-2.5-flash`) |
| `PUBLIC_APP_URL` | Base URL embedded in generated offer QR codes | `http://localhost:5173` | Optional (default `http://localhost:5173`) |

---

## 10. API Reference

### 10.1 Auth (`/api/auth`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public (rate-limited) | Register `candidate`, `hr`, `company_admin`, or `placement_coordinator` |
| `POST` | `/api/auth/login` | Public (rate-limited) | Authenticate, set `httpOnly` JWT cookie, log `USER_LOGIN` |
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

### 10.5 Consent, Notifications, Audit, Governance & Analytics

| Group | Endpoints |
|---|---|
| **Consent (`/api/consent`)** | `PATCH /offers/:offerId/privacy`, `GET /candidate/requests`, `PATCH /requests/:requestId/decide`, `PATCH /requests/:requestId/revoke`, `GET /hr/search`, `POST /requests`, `GET /hr/requests`, `GET /hr/requests/:requestId/data` |
| **Notifications (`/api/notifications`)** | `GET /`, `PATCH /read-all`, `PATCH /:notificationId/read` |
| **Audit (`/api/audit`)** | `GET /logs` (role-scoped), `POST /verify` (recomputes full SHA-256 chain; zero update/delete routes) |
| **Governance (`/api/governance`)** | `POST /fraud-reports`, `GET /fraud-reports/mine`, `GET /fraud-reports`, `PATCH /fraud-reports/:reportId/decision`, `GET /fraud-reports/:reportId/evidence`, `GET /blacklist`, `POST /blacklist`, `PATCH /blacklist/:entryId/revoke`, `POST /appeals`, `GET /appeals/mine`, `GET /appeals`, `PATCH /appeals/:appealId/decision`, `GET /appeals/:appealId/evidence` |
| **Analytics (`/api/analytics`)** | `GET /dashboard` (role-dispatched), `GET /placement` (`placement_coordinator` / `platform_admin`, `k >= 5` enforced) |

---

## 11. Testing & Build Verification

The backend includes 11 integration test suites (`server/tests/phase1.auth.test.js` through `phase11.analytics.test.js`) using Node's native `node:test`, `supertest`, and `mongodb-memory-server`.

```bash
# Run all 19 backend integration tests
npm --prefix server test

# Build frontend for production
npm --prefix client run build
```

**Verified test coverage (19 / 19 passing):**
- Auth, `bcrypt` hashing, `httpOnly` cookie session lifecycle, `platform_admin` self-registration block
- Free-domain rejection, company document download isolation, cross-company HR approval block, verified company gate
- Official offer issuance (`fixed + variable === ctc`), PDF/QR disk & SHA-256 verification, PDF access control
- Public `/api/public/verify/:offerId` strict PII exclusion & constant-time hash comparison
- Gemini Zod retry (`retried_success`), outage/unconfigured fallback (`fallback_pending`/`not_configured`), scam & prompt-injection detection
- Exact hash, reused Offer ID, `(candidate, company, role)`, and fuzzy duplicate detection with peer privacy redaction
- Consent field masking, expiry auto-transition, and immediate revocation blocking
- Offer status state machine, status history, and notification read/unread counts
- Append-only audit chain tampering detection (`brokenAtSequence` detection)
- Fraud evidence permissions, blacklist synchronization, appeal approval auto-revocation, and Placement Coordinator `k >= 5` suppression

---

## 12. Security Considerations

- **Credential & Session Security:** Passwords hashed with `bcrypt` (12 rounds); JWT stored exclusively in `httpOnly`, `SameSite=Lax` cookies; `helmet` HTTP security headers; `express-rate-limit` on `/api` and stricter limits on `/api/auth/login` & `/register`.
- **NoSQL Injection & Input Validation:** Recursive `$` / `.` key stripping (`server/utils/sanitizer.js`) plus Zod schema validation (`server/middleware/validate.js`).
- **Private Document Storage:** All company docs, offer PDFs, and fraud evidence files are stored in `server/uploads/` with randomized `crypto.randomUUID()` filenames and served strictly via authorized controller checks—never via `express.static`.
- **Privacy Guarantees:** Public `/verify/:offerId` never exposes candidate PII or compensation; Placement Coordinator analytics suppress groups `< 5` offers; duplicate warnings redact peer records (`redacted: true`, `reference: null`) for unauthorized viewers.

---

## 13. Observability & Audit Integrity

- **Health Endpoint:** `GET /api/health` reports server status, Mongoose connection state (`dbConnected`), and UTC timestamp.
- **Tamper-Evident Audit Chain:** Every sensitive action (`USER_LOGIN`, `OFFER_ISSUED`, `OFFER_UPLOADED`, `OFFER_STATUS_UPDATED`, `PRIVACY_UPDATED`, `CONSENT_*`, `HR_DATA_ACCESSED`, `FRAUD_REPORT_*`, `BLACKLIST_UPDATED`, `APPEAL_*`) is hashed with `previousHash` using SHA-256. Calling `POST /api/audit/verify` (or clicking **Verify Log Integrity** in the UI) recomputes every link from genesis to head and pinpoints the exact `brokenAtSequence` if any record was altered.

---

## 14. Roadmap & Known Limitations

### Known Limitations & Open Hardening Items

| # | Item | Impact / Context |
|---|---|---|
| 1 | **Email verification (OTP/link) not yet implemented** | Candidates registering with an email can immediately access offers addressed to `candidateEmail`; adding email verification prevents pre-registration claiming |
| 2 | **Offer expiry auto-enforcement** | `ConsentRequest` auto-transitions to `expired`, whereas `Offer.expiryDate < now` is not yet enforced in `updateOfferStatus` or `publicVerify.service.js` |
| 3 | **Live webcam QR stream** | `PublicVerifyPage.jsx` supports Offer ID input, verify URL paste, and QR image upload (`jsqr`), but not live webcam streaming |
| 4 | **Orphaned uploads on failed Zod validation** | Multer saves files before `validateBody` runs on `/companies/register`, `/governance/fraud-reports`, and `/governance/appeals`; failed requests should unlink `req.file.path` |
| 5 | **Audit sequence concurrency** | `appendAuditLog` reads the latest `sequence` then inserts `sequence + 1`; under high concurrency, an atomic counter or retry on `E11000` is recommended |
| 6 | **Frontend bundle splitting** | Production `vite build` outputs a single ~964 kB JS bundle; route-level `React.lazy` splitting will reduce initial load size |

### Planned Enhancements

- Email verification flow for candidate and corporate onboarding
- Automatic `Expired` offer status checks on acceptance and public verification
- Live camera QR scanner on `/verify`
- Route-based code splitting (`React.lazy`) and `trust proxy` configuration for reverse-proxy cloud deployments

---

## 15. Contributing Guide

### 15.1 Branch & Commit Conventions

- Branch naming: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `refactor/<topic>`, `test/<topic>`
- Commit format: `<type>(<scope>): <subject>` (e.g., `fix(offers): enforce expiryDate check on acceptance`)

### 15.2 Pull Request Checklist

- [ ] No `.env` files, API keys, or MongoDB credentials committed
- [ ] New backend routes include `authenticate`, `authorize(...)`, and `validateBody(...)`
- [ ] All backend tests pass (`npm --prefix server test`)
- [ ] Frontend production build succeeds (`npm --prefix client run build`)
- [ ] `README.md` / `.env.example` updated if environment variables or APIs changed

---

## 16. License

ISC License

```text
Copyright (c) 2026 OfferTrust Contributors

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```
