# APON Health — Multi-Branch Healthcare Management Platform

APON Health is a production-minded multi-branch healthcare and diagnostic center management platform built as two independently deployable applications inside this repository.

## Repository Structure

```text
apon_health/
├── APON-Health/
│   ├── apon-api/          # Backend REST API & Socket.IO server (Express 5, Prisma 6, PostgreSQL)
│   └── apon-web/          # Frontend web application (Next.js 16, React 19, Tailwind CSS 4)
├── APON_HEALTH_SUBMISSION.md
├── PROJECT_PROGRESS.md
└── README.md
```

## Technology Stack

- **Frontend (`APON-Health/apon-web`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui, TanStack Query, Axios, React Hook Form, Zod, Socket.IO Client, Recharts
- **Backend (`APON-Health/apon-api`):** Node.js, Express 5, TypeScript, Prisma ORM 6, PostgreSQL, Socket.IO, Zod, JWT + HTTP-only cookies, Pino, Swagger/OpenAPI
- **Testing:** Vitest, Supertest

## Core Modules

- **Authentication & RBAC:** HTTP-only JWT cookies, refresh token rotation with replay detection, double-submit CSRF protection, and branch-scoped permissions for 6 roles (`SUPER_ADMIN`, `BRANCH_ADMIN`, `RECEPTIONIST`, `DOCTOR`, `LAB_TECHNICIAN`, `PATIENT`).
- **Centralized Patient Registry:** Global MRN generation, cross-branch duplicate detection, and branch visit linking.
- **Doctors & Appointments:** Multi-branch schedules, overlap checks, break windows, schedule exceptions, `Asia/Dhaka` slot generation, and PostgreSQL `EXCLUDE USING gist` overlap prevention.
- **Real-Time Queue:** Atomic daily serial counters (`BranchQueueCounter`), optimistic call-next conflict prevention, and authenticated Socket.IO branch/patient rooms.
- **Diagnostics & Reports:** Test catalog, branch pricing, sample barcode tracking, private report storage, doctor approval, controlled release, and authenticated downloads.
- **Billing & Financial Ledger:** Exact integer-paisa `BDT` calculations, idempotent partial/full payments, immutable payment records, and bounded refunds.
- **Analytics, Audit & Notifications:** Server-side aggregations, immutable `audit_logs` (protected by a PostgreSQL trigger), and in-app/simulated notifications.

## Local Development Setup

### 1. Backend (`APON-Health/apon-api`)
```bash
cd APON-Health/apon-api
cp .env.example .env       # Set DATABASE_URL and 32+ char JWT secrets
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
npm run dev                # http://localhost:4000 (Swagger: /api/v1/docs)
```

### 2. Frontend (`APON-Health/apon-web`)
```bash
cd APON-Health/apon-web
cp .env.example .env.local
npm install
npm run dev                # http://localhost:3000
```

## Fictional Demo Credentials

Seeded by `npx prisma db seed` (password: `AponDev!2026ChangeMe`):
- **Super Admin:** `superadmin@aponhealth.example`
- **Branch Admin:** `branchadmin.north@aponhealth.example`
- **Receptionist:** `reception.north@aponhealth.example`
- **Doctor:** `dr.farhana@aponhealth.example`
- **Lab Technician:** `lab.north@aponhealth.example`
- **Patient:** `patient.demo@aponhealth.example`

## Deployment (Monorepo)

- **Backend (Render):** Connect this repository and set **Root Directory** to `APON-Health/apon-api` (Build: `npm ci && npx prisma generate && npm run build`, Start: `npx prisma migrate deploy && npm run start`).
- **Frontend (Vercel):** Connect this repository and set **Root Directory** to `APON-Health/apon-web`.

## Verification & Tests

```bash
cd APON-Health/apon-api
npm run typecheck && npm run lint && npm test && npm run build

cd ../apon-web
npm run typecheck && npm run lint && npm run build
```
