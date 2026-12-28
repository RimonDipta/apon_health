# APON Health — Backend API (`apon-api`)

Production-minded modular monolith backend for **APON Health**, a multi-branch healthcare and diagnostic center management platform.

## Technology Stack

- **Runtime:** Node.js, TypeScript
- **Framework:** Express 5
- **Database & ORM:** PostgreSQL, Prisma ORM 6
- **Realtime:** Socket.IO
- **Validation & Security:** Zod, Helmet, CORS, Express Rate Limit, JWT, HTTP-only cookies, bcryptjs
- **Logging:** Pino structured JSON logger with PII/secret redaction
- **Testing:** Vitest, Supertest

## Folder Structure

```text
apon-api/
├── prisma/
│   └── schema.prisma         # Prisma client & PostgreSQL datasource config
├── src/
│   ├── config/               # Environment validation, database singleton, logger
│   ├── middleware/           # Auth/RBAC, branch isolation, validation, security, 404 & error handler
│   ├── modules/              # Domain modules (controller, service, repository, schema, routes)
│   │   ├── audit/            # Audit event types & contracts
│   │   └── health/           # System & database health check module
│   ├── realtime/             # Socket.IO server setup
│   ├── types/                # Shared TypeScript types & Express augmentations
│   ├── utils/                # AppError, cookie options, JWT & password helpers
│   ├── app.ts                # Express application assembly
│   └── server.ts             # HTTP server bootstrap & graceful shutdown
├── tests/                    # Vitest + Supertest integration & unit tests
├── .env.example
├── eslint.config.mjs
├── tsconfig.json
└── vitest.config.ts
```

## Installation

```bash
npm install
npx prisma generate
```

## Environment Configuration

Copy `.env.example` to `.env` and provide local PostgreSQL credentials and strong random secrets:

```bash
cp .env.example .env
```

Never commit `.env` or real credentials.

## Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start development server with hot reload (`tsx watch`) |
| `npm run typecheck` | Run strict TypeScript type checking |
| `npm run lint` | Run ESLint across `src` and `tests` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start` | Run compiled production server |
| `npm test` | Run Vitest test suite |
| `npm run prisma:validate` | Validate Prisma schema |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate:deploy` | Apply database migrations to PostgreSQL |
| `npm run prisma:seed` | Seed fictional development data |

## Database Setup

1. Ensure PostgreSQL is running and create the database (e.g., `apon_health`).
2. Configure `DATABASE_URL` in `.env` (see `.env.example`).
3. Apply migrations and seed development data:

```bash
npx prisma migrate deploy
npx prisma db seed
```

See `prisma/schema.prisma` and `prisma/migrations/0001_init_apon_health/migration.sql` for the relational schema, PostgreSQL `EXCLUDE USING gist` appointment overlap protection, financial `CHECK` constraints, and immutable `audit_logs` trigger.

## Health Check

- `GET /api/v1/health` — Verifies application uptime and executes a live `SELECT 1` query against PostgreSQL. Returns `200` when healthy (`ok`) or `503` when the database is unreachable (`degraded`).

## Authentication & Authorization (Phase 3)

### Authentication Flow
1. `POST /api/v1/auth/login` validates email/password with Zod, verifies `bcrypt` password hash, blocks inactive users (`403 ACCOUNT_INACTIVE`), creates a hashed `RefreshSession` in PostgreSQL, and issues:
   - `apon_access_token` (HTTP-only, 15m default)
   - `apon_refresh_token` (HTTP-only, 7d default)
   - `apon_csrf_token` (readable double-submit CSRF cookie)
2. `POST /api/v1/auth/refresh` rotates the refresh token in a database transaction. If a revoked or missing refresh token is replayed, **all** active sessions for that user are revoked (`401 TOKEN_REUSE_DETECTED`) and an `AUTH_REFRESH_REPLAY_DETECTED` audit record is written.
3. `POST /api/v1/auth/logout` revokes the current refresh session and clears cookies.
4. `POST /api/v1/auth/revoke-sessions` revokes all active sessions for the authenticated user.
5. `GET /api/v1/auth/me` returns the live sanitized user profile, authorized branches, and permissions.

### Cookie & CSRF Configuration
- Auth cookies use `httpOnly: true`, `secure: true` in production (or when `COOKIE_SECURE=true`), and `sameSite: 'strict'` in production (`'lax'` in development).
- Cookie-authenticated mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require the `X-CSRF-Token` header matching `apon_csrf_token` (verified with `crypto.timingSafeEqual`).

### Role Permissions & Branch Authorization
- Centralized permission matrix in `src/config/permissions.ts` (`requirePermissions(...)`) and branch isolation (`requireBranchAccess(...)`).
- `SUPER_ADMIN` has global administrative access.
- `BRANCH_ADMIN` is scoped to assigned branches and cannot create/modify `SUPER_ADMIN` or `BRANCH_ADMIN` accounts (`403 PRIVILEGE_ESCALATION_DENIED`).
- `PATIENT` can only access their own patient record (`403 FORBIDDEN` on cross-patient access).

### Auth & User Management Endpoints
- `GET /api/v1/auth/csrf` — Retrieve/initialize CSRF token cookie
- `POST /api/v1/auth/login` — Email/password sign-in (rate-limited)
- `POST /api/v1/auth/refresh` — Rotate refresh session (rate-limited)
- `POST /api/v1/auth/logout` — Revoke session and clear cookies
- `POST /api/v1/auth/revoke-sessions` — Revoke all sessions for current user
- `GET /api/v1/auth/me` — Current authenticated user profile
- `GET /api/v1/users/branches` — Branches authorized for current user
- `GET /api/v1/users/patients/:patientId` — Scoped patient identity check
- `GET /api/v1/users` — List users (branch-scoped for `BRANCH_ADMIN`)
- `POST /api/v1/users` — Create employee/user account (with privilege escalation guards)
- `PATCH /api/v1/users/:id` — Update user details
- `PATCH /api/v1/users/:id/role` — Assign role (prevents self-role change & escalation)
- `PUT /api/v1/users/:id/branches` — Assign branch access
- `PATCH /api/v1/users/:id/status` — Activate/deactivate account (revokes sessions on deactivation)

### Development Seed Accounts
Seeded by `npx prisma db seed` (development only, password `AponDev!2026ChangeMe`):
- `superadmin@aponhealth.example` (`SUPER_ADMIN`)
- `branchadmin.north@aponhealth.example` (`BRANCH_ADMIN`)
- `reception.north@aponhealth.example` (`RECEPTIONIST`)
- `dr.farhana@aponhealth.example` (`DOCTOR`)
- `lab.north@aponhealth.example` (`LAB_TECHNICIAN`)
- `patient.demo@aponhealth.example` (`PATIENT`)

### Automated Testing
Run `npm test` in `apon-api` to execute all 9 Vitest + Supertest suites (44 tests total):
- `tests/health.test.ts` — Liveness & PostgreSQL connectivity checks
- `tests/auth.test.ts` — Login, logout, refresh rotation, replay detection, CSRF, inactive users
- `tests/users.test.ts` — RBAC, branch isolation, privilege escalation guards
- `tests/patients.test.ts` — Centralized patient registration, search, duplicate detection, cross-branch linking
- `tests/appointments.test.ts` — Slot generation, `EXCLUDE USING gist` conflict handling, cancellations & rescheduling
- `tests/queue.test.ts` — Atomic daily serials, concurrent call conflict prevention, state transitions
- `tests/diagnostics.test.ts` — Orders, sample collection/rejection, report approval & private download auth
- `tests/billing.test.ts` — Integer-paisa totals, idempotent payments, partial payments, refund caps
- `tests/analytics.test.ts` — Timezone-aware operational & financial aggregation

## Entity Relationship Diagram (ERD)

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
