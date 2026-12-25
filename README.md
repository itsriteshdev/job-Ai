# JobPilot AI — Phase 1 (Foundation & SaaS UI)

**Your Career. Powered by AI.**

JobPilot AI is a production-oriented, multi-tenant SaaS platform designed for AI-powered job discovery, description analysis, skill matching, ATS-friendly resume tailoring, and application tracking.

> **Phase 1 Scope:** Foundation only — complete authentication, multi-tenant workspaces, dashboard shell, profile management, notification & privacy settings, password reset token infrastructure, and clean placeholder modules ready for Phase 2+. No job scraping, AI workflows, resume generation, or automated applications are implemented yet.

## Project Structure

```text
jobpilot-ai/
├── frontend/               # React + TypeScript + Vite + Tailwind + Shadcn UI
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/     # AuthLayout, DashboardLayout, RouteGuards
│   │   │   ├── shared/     # Logo, PageHeader, PlaceholderFeaturePage
│   │   │   └── ui/         # Reusable Radix/Tailwind UI primitives
│   │   ├── features/auth/  # AuthContext & session management
│   │   ├── lib/            # Axios client (in-memory JWT + CSRF + refresh), API wrappers
│   │   ├── pages/          # Landing, Auth, Dashboard, Profile, Settings, Placeholders
│   │   └── types/          # Shared API DTO TypeScript definitions
│   └── .env.example
├── backend/                # Node.js + Express 5 + TypeScript + Prisma + PostgreSQL
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── src/
│   │   ├── config/         # env, prisma, cors, logger
│   │   ├── middleware/     # auth, tenant role, csrf, validate, rateLimit, error
│   │   ├── modules/        # auth, users, tenants, profiles, notifications, dashboard
│   │   ├── routes/         # /api/v1 router
│   │   ├── types/          # Express augmentation
│   │   ├── utils/          # ApiError, response, crypto, jwt, cookies, password, slug
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/              # Integration tests (auth, rotation, CSRF, tenant isolation)
│   └── .env.example
├── database/               # Docker Compose PostgreSQL + RLS policies + setup guide
├── docs/                   # API reference & architecture decisions
└── .gitignore
```

## Quick Start (Local Development)

### 1. Start PostgreSQL
See [database/README.md](./database/README.md) for full details.

```bash
cd database
docker compose up -d
```

### 2. Configure & Run Backend

```bash
cd backend
cp .env.example .env        # Update JWT_ACCESS_SECRET with a strong random secret
npm install
npm run prisma:generate
npm run prisma:migrate:dev
npm run dev
```

API runs at `http://localhost:4000/api/v1` (health check: `GET /api/v1/health`).

### 3. Configure & Run Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

App runs at `http://localhost:5173`.

## Running Checks & Tests

```bash
# Backend
cd backend
npm run typecheck
npm run build
npm test

# Frontend
cd frontend
npm run typecheck
npm run build
```

## Documentation
- [API Reference](./docs/api.md)
- [Architecture Decisions](./docs/architecture.md)
- [Database & RLS Setup](./database/README.md)
