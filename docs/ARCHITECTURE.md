# OfferTrust System Architecture

This document describes OfferTrust's layered architecture, data flows, module map, and the design of its **Verification Pipeline** and **Selective-Disclosure Offer Passport**.

---

## 1. Architectural Layers

OfferTrust follows a clean 4-layer separation of concerns:

| Layer | Location | Responsibility |
| :--- | :--- | :--- |
| **Presentation (SPA)** | `client/src/` | React 18 + Vite + Tailwind CSS UI with lazy-loaded route chunks, `React.Context` auth state, and browser Web Crypto API verification (`passportCrypto.js`). |
| **API & Middleware** | `server/routes/`, `server/middleware/`, `server/controllers/`, `server/validators/` | Express routes guarded by `helmet`, `apiLimiter`/`authLimiter`, `noSqlSanitizer`, `authenticate` (httpOnly JWT cookie), `authorize(...roles)`, `requireVerifiedHrCompany`, `verifyFileMagicBytes`, and Zod `validateBody`. Controllers remain thin wrappers using `asyncHandler`. |
| **Domain Services** | `server/services/`, `server/constants/`, `server/utils/` | Business rules, deterministic fraud scoring, duplicate matching, PDF/QR generation, consent masking, governance workflows, analytics ($k \ge 5$ suppression), Offer Passport crypto, and SHA-256 audit chaining. |
| **Data & Storage** | `server/models/`, `server/uploads/` | Mongoose schemas (`User`, `Company`, `Offer`, `VerificationReport`, `ConsentRequest`, `FraudReport`, `BlacklistEntry`, `Appeal`, `Notification`, `AuditLog`, `PassportPresentation`) plus UUID-isolated private file storage outside the web root. |

---

## 2. Core Data Flows

```mermaid
flowchart LR
  HR["Approved HR"] -->|"POST /api/offers/issue"| OfferSvc["offer.service.js"]
  OfferSvc -->|"PDFKit + QR"| PDF["pdf.service.js"]
  OfferSvc -->|"Ed25519 Passport"| Passport["passport/store.js"]
  OfferSvc -->|"SHA-256 Chain"| Audit["audit.service.js"]

  Cand["Candidate"] -->|"POST /api/offers/upload-verify"| VerifySvc["verification.service.js"]
  VerifySvc -->|"Magic bytes + SHA-256"| Hash["hash.service.js"]
  VerifySvc -->|"Schema-validated extract"| Gemini["gemini.service.js"]
  VerifySvc -->|"Deterministic rules"| Scoring["verification/scoring.js"]
  VerifySvc -->|"Privacy-safe redaction"| Dup["duplicate.service.js"]
```

### 2.1 Official Offer Issuance Flow
1. `authenticate` + `authorize('hr')` + `requireVerifiedHrCompany` confirm the HR seat is approved and belongs to a platform-verified, non-blacklisted company.
2. `validateBody(issueOfferSchema)` verifies `Fixed + Variable = CTC` and date validity.
3. `offer.service.js` generates a unique `OT-YYYY-XXXXXX` Offer ID, creates a QR-enabled PDF via `pdf.service.js`, stores its SHA-256 digest, builds a signed Offer Passport, dispatches a candidate notification, and appends an `OFFER_ISSUED` audit entry.

### 2.2 Consent-Based Selective Sharing Flow
1. Approved HR searches candidate offers (`GET /api/consent/hr/search`), seeing **only** Offer ID and verification status (never company, role, or salary).
2. HR submits a field-level access request (`POST /api/consent/requests`).
3. Candidate approves a subset of requested fields (`PATCH /api/consent/requests/:id/decide`), while offer-level `privacy.hiddenFields` (such as `ctc`) remain strictly masked.
4. Candidate can revoke immediately (`PATCH /api/consent/requests/:id/revoke`), blocking subsequent HR reads with `403`.

---

## 3. Module Map

### Backend (`server/`)
- **Configuration & Constants:** `config/env.js`, `config/db.js`, `config/upload.js`, `constants/index.js`
- **Middleware & Shared Utils:** `middleware/auth.js`, `middleware/roles.js`, `middleware/company.js`, `middleware/validate.js`, `middleware/errorHandler.js`, `middleware/rateLimiter.js`, `utils/ownership.js`, `utils/pagination.js`, `utils/response.js`, `utils/sanitizer.js`, `utils/domainValidator.js`, `validators/common.js`
- **Verification Subsystem:** `services/verification.service.js` (upload orchestration), `services/verification/scoring.js` (deterministic scoring & signals), `services/verification/reportQueries.js` (authorized report retrieval), `services/gemini.service.js` (multimodal extraction + SHA-256 memory cache)
- **Duplicate Detection:** `services/duplicate.service.js`, `services/duplicate/matchers.js`
- **Offer & Consent:** `services/offer.service.js`, `services/offer/queries.js`, `services/consent.service.js`, `services/consent/queries.js`, `services/pdf.service.js`
- **Passport Subsystem:** `services/passport.service.js` (facade), `services/passport/crypto.js` (pure Ed25519 + commitment primitives), `services/passport/store.js` (MongoDB persistence & audit logging)
- **Company, Governance & Analytics:** `services/company.service.js`, `services/company/hrOnboarding.js`, `services/governance.service.js` (`fraudReports.js`, `blacklist.js`, `appeals.js`, `helpers.js`), `services/analytics.service.js` (`roleDashboards.js`, `placementAnalytics.js`)
- **Audit & Trust:** `services/audit.service.js`, `services/publicVerify.service.js`, `services/notification.service.js`

### Frontend (`client/src/`)
- **Shell & Routing:** `App.jsx`, `layouts/DashboardLayout.jsx`, `context/AuthContext.jsx`
- **Shared Components:** `components/StatusBadge.jsx`, `components/SkipLink.jsx`, `components/BrandMark.jsx`, `components/VerificationReportView.jsx`, `components/DuplicateWarningsPanel.jsx`, `components/DashboardCharts.jsx` (lazy-loaded)
- **Role Views & Subcomponents:**
  - `pages/DashboardHome.jsx` + `pages/dashboard/RoleDashboardViews.jsx`
  - `pages/auth/RegisterPage.jsx` + `pages/auth/RoleSpecificFields.jsx`
  - `pages/companyAdmin/CompanyTeamPage.jsx` + `CompanyProfileForm.jsx` + `HrTeamSection.jsx`
  - `pages/candidate/*`, `pages/hr/*`, `pages/platformAdmin/*`, `pages/public/*`
- **Client Crypto:** `utils/passportCrypto.js` (Web Crypto Ed25519 + SHA-256 verifier)

---

## 4. How Verification Works

1. **Cryptographic & Byte Validation:** Uploaded PDF/PNG/JPG files are checked for magic-byte headers (`verifyFileMagicBytes`) and hashed via `sha256File`.
2. **Official Registry Lookup:** The SHA-256 digest is checked against officially issued `Offer` records (`source: 'issued'`).
3. **AI Extraction with Guardrails:** `gemini.service.js` sends the file to Google Gemini with an anti-prompt-injection system instruction, strict Zod schema validation, 30s timeout, single retry, and process-local SHA-256 caching. On failure or missing API key, it safely falls back to `Pending Verification`.
4. **Deterministic Scoring (`verification/scoring.js`):** Fraud score (`0–100`) combines hash match/mismatch, payment/deposit demands, free email domain checks, company blacklist/domain alignment, Offer ID registry checks, salary math tolerance (`<= 2%`), signatory presence, and prompt-injection/urgency flags.
5. **Trust Boundary:** AI signals alone **never** set `verificationStatus = 'Verified'`. Only an exact SHA-256 hash match or a matching registered Offer ID with low risk and no hash tampering (`!officialHashMismatch`) can mark an upload `Verified`.

---

## 5. How Offer Passport Works

1. **Key Management:** Each registered company receives an Ed25519 keypair (`ensureCompanyKeyPair`), with the private key encrypted at rest using AES-256-GCM derived from `PASSPORT_ENCRYPTION_KEY` (or `JWT_SECRET` fallback). Public keys are exposed at `GET /api/companies/:companyId/public-key`.
2. **Salted Commitments & Signing (`passport/crypto.js`):** When an official offer is issued or its status changes, `createSignedPassport` generates 32-byte random salts for each claim (`company`, `role`, `ctc`, `fixed`, `variable`, `joiningDate`, `status`, threshold predicates `ctc_ge_*`, `status_accepted`, `company_verified`), computes SHA-256 commitments (`commitmentFor(salt, name, value)`), and signs the canonical sorted commitment list with the company's Ed25519 private key.
3. **Selective-Disclosure Presentations:** Candidates choose a subset of claims via `POST /api/passports/presentations`, producing a 10-minute short-lived presentation signed with `presentationId`.
4. **Dual Verification:** Browsers verify signatures, expiry, and claim commitments locally via Web Crypto (`client/src/utils/passportCrypto.js`), then confirm server-side liveness, revocation status, and canonical proof equality via `POST /api/passports/presentations/:presentationId/verify`.
