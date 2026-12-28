# APON Health — Engineering Submission Package

## 1. Business Understanding

APON Health is a multi-branch healthcare and diagnostic center operator. As the business scales across multiple urban branches, operational bottlenecks emerge:
- **Fragmented Patient Records:** Walk-in patients visiting multiple branches risk duplicate registrations and fragmented diagnostic histories.
- **Double-Booking & Schedule Conflicts:** Doctors rotating across branches can be accidentally double-booked by receptionists at different desks.
- **Queue Congestion:** Uncoordinated waiting rooms cause token collisions, skipped-patient disputes, and stale screens.
- **Diagnostic & Billing Leakage:** Uncollected or rejected samples risk premature report release, while manual billing risks floating-point drift, duplicate payments, and unapproved refunds.
- **Accountability:** Healthcare operations require strict branch-level access control and an immutable audit trail.

## 2. Prioritization

We prioritized correctness, concurrency safety, and data integrity over decorative UI breadth:
1. **Foundation & Normalized Multi-Branch Schema** (PostgreSQL + Prisma 6)
2. **Cookie-Based Auth, RBAC & Branch Isolation** (6 roles, refresh rotation, CSRF, audit)
3. **Centralized Patient Registry** (MRN + duplicate detection + branch linking)
4. **Doctor Rosters & Transaction-Safe Appointments** (`EXCLUDE USING gist` + `Asia/Dhaka` slots)
5. **Real-Time Queue & Socket.IO** (atomic daily counters + authenticated branch/patient rooms)
6. **Diagnostics & Private Report Storage** (sample tracking + doctor approval + authenticated download)
7. **Billing & Financial Ledger** (integer-paisa BDT math, idempotent payments, refund caps)
8. **Server-Side Analytics, Audit Viewer & OpenAPI Docs**

## 3. Proposed Solution

APON Health is built as two independently deployable applications:
- **`apon-api` (Backend):** Express 5 modular monolith in TypeScript backed by PostgreSQL, Prisma ORM 6, Socket.IO, Zod, Pino, and Swagger/OpenAPI.
- **`apon-web` (Frontend):** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 + TanStack Query + React Hook Form + Socket.IO Client + Recharts.

## 4. Architecture

- **Backend Modular Monolith:** Domain modules (`health`, `auth`, `users`, `patients`, `doctors`, `appointments`, `queue`, `diagnostics`, `billing`, `analytics`, `audit`, `notifications`) strictly separate `routes -> controller -> service -> repository -> schema`.
- **Database:** PostgreSQL with UUID primary keys, `Decimal(12, 2)` monetary columns, `Timestamptz(6)` UTC timestamps, `EXCLUDE USING gist` range constraints, `CHECK` constraints, and PL/pgSQL immutability triggers.
- **Real-Time:** Socket.IO server authenticates `apon_access_token` cookies on handshake and enforces server-side room authorization (`branch:<id>`, `patient:<userId>`).

## 5. Important Engineering Decisions

- **Transaction Safety & Concurrent Booking Prevention:** `appointments_no_doctor_overlap` (`EXCLUDE USING gist (doctor_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED'))`) enforces overlap prevention inside PostgreSQL, returning `409 SLOT_CONFLICT` on race conditions.
- **Role-Based & Branch-Level Access Control:** `src/config/permissions.ts` + `requirePermissions` + `requireBranchAccess` validate every request server-side. `BRANCH_ADMIN` cannot escalate roles or query other branches; `PATIENT` can only access their own records.
- **Queue Consistency:** `BranchQueueCounter` atomically increments daily per-branch, per-department serials inside a transaction. `updateMany` with `status` predicates prevents two staff members from calling the same patient simultaneously (`409 QUEUE_CONFLICT`).
- **Payment Integrity:** All monetary math uses integer paisa (`toPaisa` / `fromPaisa`). `Payment.idempotencyKey` prevents duplicate charges; `CHECK` constraints and transactional checks prevent overpayments and refunds exceeding `paidAmount`.
- **Audit Immutability:** `audit_logs_immutable_guard` trigger blocks `UPDATE` and `DELETE` on `audit_logs` at the PostgreSQL level.
- **Notification Reliability:** `dispatchNotification` persists in-app/simulated SMS/email records safely without rolling back primary clinical transactions.

## 6. Business Assumptions

- Primary operational timezone is `Asia/Dhaka` (`+06:00`); all DB timestamps are stored in UTC.
- Primary currency is `BDT` (`Decimal(12, 2)`).
- Queue serials reset daily at `00:00 Asia/Dhaka` per branch and department.
- Email and SMS notifications are simulated in development (`EMAIL_SIMULATED`, `SMS_SIMULATED`).

## 7. Trade-Offs

- **Express 5 Modular Monolith vs. Microservices:** Chosen for transactional consistency across appointments, queues, billing, and audit logs without distributed saga complexity.
- **Local Report Storage Abstraction:** `LocalReportStorage` implements `ReportStorageProvider` for local development without exposing static files; production deployments can swap in private S3/GCS signed URLs behind the same interface.

## 8. Limitations

- Live PostgreSQL `prisma migrate deploy` and `prisma db seed` were not executed on this machine because local PostgreSQL requires custom credentials in `.env`; all backend tests verify behavior against mocked Prisma transactions.
- Card and Mobile Banking payments are simulated; no live payment gateway webhook integration is included.
- Automated Playwright browser E2E tests are not yet added.

## 9. Future Improvements

- Private S3/GCS object storage adapter for `ReportStorageProvider` with short-lived signed URLs.
- Live SSLCommerz / Stripe payment gateway integration.
- Background worker (BullMQ) for scheduled appointment reminders.
- Playwright end-to-end test suite against an ephemeral PostgreSQL container in CI.

## 10. Live URLs, Setup, Demo Credentials & Testing

### Live Deployment & Repository
- **GitHub Monorepo:** `https://github.com/RimonDipta/apon_health.git` (`apon-api/` and `apon-web/`)
- **Live Frontend (Vercel):** `https://apon-health-kc5w.vercel.app`
- **Live Backend API (Render):** `https://apon-health.onrender.com`
- **Live Swagger API Docs:** `https://apon-health.onrender.com/api/v1/docs`
- **Live Health Check:** `https://apon-health.onrender.com/api/v1/health`

### Local Setup
1. **Backend (`APON-Health/apon-api`):**
   ```bash
   cp .env.example .env   # Configure DATABASE_URL and JWT secrets
   npm install
   npx prisma generate
   npx prisma migrate deploy
   npx prisma db seed
   npm run dev            # http://localhost:4000 (Swagger: /api/v1/docs)
   ```
2. **Frontend (`APON-Health/apon-web`):**
   ```bash
   cp .env.example .env.local
   npm install
   npm run dev            # http://localhost:3000
   ```

### Fictional Demo Credentials

Seeded by `npx prisma db seed` (all demo accounts share the development password **`AponDev!2026ChangeMe`**):

| Role | Email | Password | Branch Scope |
| --- | --- | --- | --- |
| **Super Admin** | `superadmin@aponhealth.example` | `AponDev!2026ChangeMe` | Global (All Branches) |
| **Branch Admin** | `branchadmin.north@aponhealth.example` | `AponDev!2026ChangeMe` | `DHK-NORTH` |
| **Receptionist** | `reception.north@aponhealth.example` | `AponDev!2026ChangeMe` | `DHK-NORTH` |
| **Doctor** | `dr.farhana@aponhealth.example` | `AponDev!2026ChangeMe` | `DHK-NORTH`, `DHK-SOUTH` |
| **Lab Technician** | `lab.north@aponhealth.example` | `AponDev!2026ChangeMe` | `DHK-NORTH` |
| **Patient** | `patient.demo@aponhealth.example` | `AponDev!2026ChangeMe` | Self-only (`APON-2026-000001`) |

### Automated Tests
```bash
cd APON-Health/apon-api
npm test          # Runs 9 test suites (44 tests)
npm run typecheck
npm run lint
npm run build
```

### Entity Relationship Diagram (ERD)

Full Prisma schema: `APON-Health/apon-api/prisma/schema.prisma`

```mermaid
erDiagram
  Branch ||--o{ UserBranchAccess : "grants access"
  User ||--o{ UserBranchAccess : "assigned to"
  User ||--o{ RefreshSession : "owns"
  User ||--o| Patient : "portal account"
  User ||--o| Doctor : "clinician account"

  Patient ||--o{ PatientBranchProfile : "visited"
  Branch ||--o{ PatientBranchProfile : "tracks"

  Doctor ||--o{ DoctorBranchSchedule : "works"
  Branch ||--o{ DoctorBranchSchedule : "hosts"
  Doctor ||--o{ DoctorScheduleException : "has"

  Patient ||--o{ Appointment : "books"
  Doctor ||--o{ Appointment : "consults"
  Branch ||--o{ Appointment : "schedules"
  Appointment ||--o{ AppointmentStatusHistory : "logs"
  Appointment ||--o| QueueEntry : "checks into"

  Branch ||--o{ BranchQueueCounter : "resets daily"
  Branch ||--o{ QueueEntry : "manages"
  Doctor ||--o{ QueueEntry : "serves"
  Patient ||--o{ QueueEntry : "waits in"

  DiagnosticTest ||--o{ BranchDiagnosticPricing : "priced at"
  Branch ||--o{ BranchDiagnosticPricing : "sets"
  Patient ||--o{ DiagnosticOrder : "orders"
  Branch ||--o{ DiagnosticOrder : "processes"
  DiagnosticOrder ||--|{ DiagnosticOrderItem : "contains"
  DiagnosticTest ||--o{ DiagnosticOrderItem : "tested as"

  Patient ||--o{ Invoice : "billed"
  Branch ||--o{ Invoice : "issues"
  Invoice ||--|{ InvoiceItem : "itemizes"
  Invoice ||--o{ Payment : "receives"
  Payment ||--o{ Refund : "refunded by"

  Branch ||--o{ AuditLog : "scoped to"
  User ||--o{ AuditLog : "acted by"
  User ||--o{ Notification : "notified"
```

### Deployment
- **Backend (Render):** Configured via `APON-Health/apon-api/render.yaml`. Set `DATABASE_URL`, `CORS_ORIGIN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECURE=true`, and `COOKIE_DOMAIN`.
- **Frontend (Vercel):** Configured via `APON-Health/apon-web/vercel.json`. Set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL` to your deployed Render API URL.
