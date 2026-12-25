# JobPilot AI — Architecture Decisions (Phase 1)

## 1. Modular Monolith
Frontend (`frontend/`) and backend (`backend/`) are independent TypeScript applications. The backend is organized as a feature-based modular monolith (`auth`, `users`, `tenants`, `profiles`, `notifications`, `dashboard`). Future phases (`jobs`, `matching`, `resumes`, `applications`) can be added directly under `backend/src/modules/` without splitting into microservices prematurely.

## 2. Layered Module Pattern
Each backend module separates responsibilities cleanly:
- `*.types.ts` — DTOs and domain interfaces
- `*.schema.ts` — Zod validation schemas
- `*.service.ts` — Business logic and Prisma queries (tenant-scoped)
- `*.controller.ts` — HTTP request/response orchestration
- `*.routes.ts` — Express router wiring middleware, validation, and handlers

## 3. Authentication & Token Storage
- **Access tokens (JWT)**: 15-minute expiry, signed with HS256, held **strictly in JavaScript memory** on the frontend (`apiClient.ts`) to prevent XSS token exfiltration from `localStorage`.
- **Refresh tokens**: 48-byte cryptographically random opaque tokens stored only as SHA-256 hashes in PostgreSQL (`refresh_tokens`). Delivered via `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookies scoped to `/api/v1/auth`.
- **Rotation & reuse detection**: Every refresh rotates the token inside a DB transaction, keeping the same `familyId`. If an already-revoked token is replayed, the entire family is revoked immediately.
- **CSRF defense**: Double-submit cookie (`jp_csrf_token`) compared with constant-time equality against `X-CSRF-Token`, combined with explicit `Origin` allow-list checks.
- **Password hashing**: `bcryptjs` (pure JS bcrypt implementation producing standard `$2b$` hashes, chosen for reliable cross-platform builds on Windows/Linux/macOS without requiring native C++ toolchains).

## 4. Multi-Tenant Data Model
- Every newly registered user receives a personal `Tenant` workspace (`isPersonal: true`) and an `OWNER` `TenantMember` row inside a single database transaction.
- `createAuthMiddleware` verifies the user **and** their active `TenantMember` row on every request. Client-supplied `X-Tenant-Id` headers are never trusted without DB authorization.
- `database/rls_policies.sql` provides PostgreSQL Row-Level Security policies ready for defense-in-depth deployment.

## 5. Honest Phase 1 Telemetry
The dashboard API (`GET /api/v1/dashboard/overview`) strictly returns real zero counts for job discovery, matching, resumes, and applications, avoiding misleading hardcoded sample data.

## 6. Dependency Injection for Testability
`createApp(prisma)` accepts a `PrismaClient` instance rather than importing a hardwired global singleton directly into controllers. This allows production (`server.ts`) to pass the PostgreSQL Prisma client and integration tests to run against either a live PostgreSQL instance or a clean in-memory Prisma test harness.
