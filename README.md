# OfferTrust

**OfferTrust** is a full-stack job offer verification, fraud detection, and consent-based employment data sharing platform. Every official offer carries a unique Offer ID, a SHA-256 document hash, a public QR verification link, AI-assisted fraud analysis, duplicate detection, field-level consent controls, and an append-only hash-chained audit trail.

---

## Tech Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, React Router, Axios, Recharts, Lucide React, `jsqr`
- **Backend:** Node.js, Express 4, MongoDB Atlas / Mongoose, JWT (`httpOnly` cookies), `bcrypt`, `zod`, `helmet`, `express-rate-limit`, `multer`, `pdfkit`, `qrcode`
- **AI:** Google Gemini API (`@google/genai`, configurable via `GEMINI_MODEL`, default `gemini-2.5-flash`)

---

## Architecture Overview

```text
Routes -> Authentication Middleware -> Role & Company Middleware -> Controllers -> Services -> Models
```

### Core Backend Services (`server/services/`)
- `hash.service.js`: SHA-256 file, buffer, and text hashing.
- `pdf.service.js`: Official offer letter PDF generation (PDFKit) with embedded QR code (`qrcode`) pointing to `/verify/:offerId`.
- `gemini.service.js`: Multimodal PDF/image extraction using `GEMINI_MODEL`, prompt-injection hardening, Zod schema validation, 1x automatic retry, and crash-safe `Pending Verification` fallback.
- `verification.service.js`: Deterministic fraud scoring (`0–100`), risk classification (`Low`/`Medium`/`High`), corporate domain alignment, and Offer ID/hash verification.
- `duplicate.service.js`: Exact SHA-256 hash matching, reused Offer ID detection, exact `(candidate, company, role)` matching, and fuzzy matching with viewer-scoped privacy redaction.
- `consent.service.js`: Per-offer visibility (`private`, `restricted`, `verified_only`), field-level masking, timed grants, and immediate revocation.
- `audit.service.js`: Append-only SHA-256 hash-chained ledger (`previousHash -> currentHash`) with full chain integrity verification.
- `governance.service.js`: Fraud reporting with evidence uploads, Platform Admin investigation decisions, blacklist management, and appeals.
- `analytics.service.js`: Real MongoDB aggregations for all 5 roles, enforcing k-anonymity (`count >= 5`) on Placement Coordinator views.

---

## Folder Structure

```text
OfferTrust/
├── client/
│   └── src/
│       ├── components/        # BrandMark, StatusBadge, VerificationReportView, DuplicateWarningsPanel
│       ├── context/           # AuthContext
│       ├── layouts/           # DashboardLayout (shared sidebar + topbar + notification polling)
│       ├── pages/             # Role pages, Auth pages, PublicVerifyPage, AuditTrailPage, NotificationsPage
│       ├── routes/            # ProtectedRoute, RoleRoute
│       ├── services/          # Axios instance & domain API clients
│       └── utils/             # Role navigation & helpers
├── server/
│   ├── config/                # env.js, db.js, upload.js
│   ├── controllers/
│   ├── middleware/            # auth, roles, company, validate, rateLimiter, errorHandler
│   ├── models/                # User, Company, HrInvite, Offer, VerificationReport,
│   │                          # ConsentRequest, Notification, AuditLog, FraudReport, BlacklistEntry, Appeal
│   ├── prompts/               # offerExtraction.prompt.js
│   ├── routes/
│   ├── scripts/               # Standalone manual seed.js
│   ├── services/
│   ├── tests/                 # Automated integration test suites (Phases 1–11)
│   └── utils/                 # AppError, asyncHandler, sanitizer, domainValidator
├── .env.example
└── README.md
```

---

## Local Setup

### 1. Environment Variables
Copy `.env.example` to `server/.env` and fill in your real credentials:

```bash
cp .env.example server/.env
```

Required variables in `server/.env`:
- `MONGODB_URI`: MongoDB Atlas connection string
- `JWT_SECRET`: Strong random secret for signing `httpOnly` JWT cookies
- `GEMINI_API_KEY`: Google Gemini API key (optional for fallback mode; required for live AI extraction)
- `GEMINI_MODEL`: e.g. `gemini-2.5-flash`
- `CLIENT_URL` & `PUBLIC_APP_URL`: `http://localhost:5173`

### 2. Install Dependencies

```bash
npm --prefix server install
npm --prefix client install
```

### 3. Run Development Servers

```bash
# Terminal 1 – Backend API (port 5000)
npm --prefix server run dev

# Terminal 2 – Frontend Vite dev server (port 5173, proxies /api -> localhost:5000)
npm --prefix client run dev
```

### 4. Optional Manual Demo Seed
`server/scripts/seed.js` is **never** executed automatically. To populate demo accounts and a sample verified offer manually:

```bash
node server/scripts/seed.js
```

---

## Automated Tests

Run the full backend integration suite (uses `node:test`, `supertest`, and `mongodb-memory-server`):

```bash
npm --prefix server test
```

Build the frontend for production:

```bash
npm --prefix client run build
```

---

## Key API Endpoints

- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`
- **Companies & HR:** `POST /api/companies/register`, `GET /api/companies/mine`, `GET /api/companies/directory`, `POST /api/companies/hr/request-link`, `POST /api/companies/hr/redeem-invite`, `POST /api/companies/hr/invite`, `PATCH /api/companies/hr/:userId/review`, `GET /api/companies/admin/queue`, `PATCH /api/companies/:companyId/review`, `GET /api/companies/:companyId/document`
- **Offers & AI Verification:** `POST /api/offers/issue`, `GET /api/offers/company`, `POST /api/offers/upload-verify`, `GET /api/offers/mine`, `GET /api/offers/:offerId/report`, `GET /api/offers/:offerId/duplicates`, `GET /api/offers/:offerId/pdf`, `PATCH /api/offers/:offerId/status`
- **Public Verification:** `GET /api/public/verify/:offerId`, `POST /api/public/verify/:offerId/hash`
- **Consent & Privacy:** `PATCH /api/consent/offers/:offerId/privacy`, `GET /api/consent/candidate/requests`, `PATCH /api/consent/requests/:requestId/decide`, `PATCH /api/consent/requests/:requestId/revoke`, `GET /api/consent/hr/search`, `POST /api/consent/requests`, `GET /api/consent/hr/requests`, `GET /api/consent/hr/requests/:requestId/data`
- **Notifications & Audit:** `GET /api/notifications`, `PATCH /api/notifications/:notificationId/read`, `PATCH /api/notifications/read-all`, `GET /api/audit/logs`, `POST /api/audit/verify`
- **Governance & Appeals:** `POST /api/governance/fraud-reports`, `GET /api/governance/fraud-reports`, `PATCH /api/governance/fraud-reports/:reportId/decision`, `GET /api/governance/blacklist`, `POST /api/governance/blacklist`, `PATCH /api/governance/blacklist/:entryId/revoke`, `POST /api/governance/appeals`, `GET /api/governance/appeals`, `PATCH /api/governance/appeals/:appealId/decision`
- **Analytics:** `GET /api/analytics/dashboard`, `GET /api/analytics/placement`

---

## Security & Privacy Highlights

- Passwords hashed with `bcrypt`; JWTs stored exclusively in `httpOnly` `SameSite=Lax` cookies.
- Uploaded PDFs/images and generated offer PDFs are stored outside public static serving with randomized UUID filenames and authorized-only download routes.
- Public verification (`/verify/:offerId`) strictly returns only `issuingCompany`, `verificationStatus`, `issueDate`, and `Genuine` / `Not Found`.
- Placement Coordinator analytics suppress any company or branch cohort with fewer than 5 offers (`k >= 5`).
- Audit logs are append-only with SHA-256 hash chaining and zero update/delete endpoints.

---

## Demo Walkthrough for Judges

1. **Company & HR Onboarding:** Register a Company Admin, submit an official corporate domain and verification PDF, approve the company as Platform Admin, and approve the HR recruiter.
2. **Official Offer Issuance:** HR issues an offer (`Fixed + Variable = CTC`), generating an Offer ID, QR-embedded PDF, SHA-256 digest, candidate notification, and audit entry.
3. **Public QR Verification:** Open `/verify/:offerId` (or upload a QR screenshot / check local PDF SHA-256) to verify `Genuine` status with zero candidate PII exposed.
4. **AI Fraud & Duplicate Analysis:** Candidate uploads a suspicious PDF (e.g., demanding registration fees or using a free `gmail.com` recruiter email) to inspect the 0–100 Fraud Score, explainable signals, and privacy-safe duplicate warnings.
5. **Consent & Revocation:** HR searches candidate by email and requests specific fields; Candidate approves a subset while masking CTC, HR reads masked data, and Candidate clicks **Revoke Immediately** to block further access.
6. **Tamper-Evident Audit & Governance:** Platform Admin reviews fraud reports, manages the blacklist/appeals, and clicks **Verify Log Integrity** on the Audit Trail.

---

## Deployment Notes

- Build the frontend (`npm --prefix client run build`) and serve `client/dist/` behind a reverse proxy or static host configured with `VITE_API_URL` pointing to your Express API.
- Set `NODE_ENV=production`, `CLIENT_URL`, `PUBLIC_APP_URL`, `MONGODB_URI`, `JWT_SECRET`, and `GEMINI_API_KEY` in your hosting environment.
