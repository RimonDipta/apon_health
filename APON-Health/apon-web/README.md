# APON Health — Frontend Web Application (`apon-web`)

Production-minded Next.js frontend for **APON Health**, a multi-branch healthcare and diagnostic center management platform.

## Technology Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling & UI:** Tailwind CSS 4, shadcn/ui primitives, Lucide React
- **Data & Forms:** TanStack Query, Axios, React Hook Form, Zod
- **Realtime & Charts:** Socket.IO Client, Recharts

## Folder Structure

```text
apon-web/
├── src/
│   ├── app/
│   │   ├── (auth)/login/        # Enterprise clinical sign-in page
│   │   ├── (dashboard)/         # Authenticated shell + module routes
│   │   ├── error.tsx            # Global error boundary
│   │   ├── loading.tsx          # Global loading boundary
│   │   ├── not-found.tsx        # 404 page
│   │   ├── globals.css          # Design tokens & Tailwind CSS 4 theme
│   │   └── layout.tsx           # Root layout, Geist fonts, QueryProvider
│   ├── components/
│   │   ├── auth/                # LoginForm
│   │   ├── dashboard/           # SystemHealthCard, ModulePlaceholder
│   │   ├── layout/              # AppShell, Sidebar, Header
│   │   ├── providers/           # QueryProvider
│   │   └── ui/                  # Reusable UI primitives
│   ├── config/                  # Public env & role-based navigation config
│   ├── hooks/                   # TanStack Query hooks
│   ├── lib/                     # Axios client, Socket.IO factory, utilities
│   └── types/                   # Auth & branch context types
├── .env.example
├── components.json
├── eslint.config.mjs
├── next.config.ts
└── tsconfig.json
```

## Installation

```bash
npm install
```

## Environment Configuration

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Configure `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL` to point to `apon-api`. Never expose secrets or database credentials in frontend environment variables.

## Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server on port 3000 |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm run build` | Build production Next.js bundle |
| `npm run start` | Start production Next.js server |
