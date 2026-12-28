# APON Health — Multi-Branch Healthcare Management Platform

APON Health is a production-minded multi-branch healthcare and diagnostic center management platform built as two independently deployable applications inside this repository.

## Repository Structure

```text
apon_health/
├── apon-api/          # Backend REST API & Socket.IO server (Express 5, Prisma 6, PostgreSQL)
├── apon-web/          # Frontend web application (Next.js 16, React 19, Tailwind CSS 4)
└── README.md
```

## Technology Stack

- **Frontend (`apon-web`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui, TanStack Query, Axios, React Hook Form, Zod, Socket.IO Client, Recharts
- **Backend (`apon-api`):** Node.js, Express 5, TypeScript, Prisma ORM 6, PostgreSQL, Socket.IO, Zod, JWT + HTTP-only cookies, Pino, Swagger/OpenAPI
- **Testing:** Vitest, Supertest

## Local Development Setup

### 1. Backend (`apon-api`)
```bash
cd apon-api
cp .env.example .env       # Set DATABASE_URL and 32+ char JWT secrets
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
npm run dev                # http://localhost:4000 (Swagger: /api/v1/docs)
```

### 2. Frontend (`apon-web`)
```bash
cd apon-web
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

- **Backend (Render):** Connect this repository and set **Root Directory** to `apon-api` (Build: `npm ci && npx prisma generate && npm run build`, Start: `npx prisma migrate deploy && npm run start`).
- **Frontend (Vercel):** Connect this repository and set **Root Directory** to `apon-web`.

## Verification & Tests

```bash
cd apon-api
npm run typecheck && npm run lint && npm test && npm run build

cd ../apon-web
npm run typecheck && npm run lint && npm run build
```