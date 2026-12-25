# Database Setup Guide — JobPilot AI

JobPilot AI uses **PostgreSQL 16+** managed through **Prisma ORM**.

## Option A: Start PostgreSQL with Docker Compose (Recommended)

```bash
cd database
docker compose up -d
docker compose ps
```

Default connection string:

```env
DATABASE_URL="postgresql://jobpilot:jobpilot_dev_password@localhost:5432/jobpilot_ai?schema=public"
```

## Option B: Use a Local PostgreSQL Installation

1. Install PostgreSQL 16 or newer.
2. Create the database and role:

```sql
CREATE USER jobpilot WITH PASSWORD 'jobpilot_dev_password';
CREATE DATABASE jobpilot_ai OWNER jobpilot;
\c jobpilot_ai
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
```

3. Set `DATABASE_URL` in `backend/.env`.

## Run Prisma Migrations

From `jobpilot-ai/backend`:

```bash
# Generate Prisma Client
npm run prisma:generate

# Apply migrations in development
npm run prisma:migrate:dev

# Or deploy existing migrations in staging/production
npm run prisma:migrate:deploy
```

## Applying Row-Level Security (RLS) Policies

Phase 1 enforces tenant isolation at the application middleware and service layer (verifying `TenantMember` on every request). For defense-in-depth in production PostgreSQL environments:

1. Create a non-superuser runtime role (`jobpilot_app`) with `SELECT, INSERT, UPDATE, DELETE` grants on public tables.
2. Review and execute `database/rls_policies.sql` using your migration role.
3. Wrap tenant-scoped Prisma operations in a `$transaction` setting:
   ```ts
   await prisma.$transaction(async (tx) => {
     await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
     await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId}, true)`;
     return tx.notification.findMany({ where: { tenantId, userId } });
   });
   ```

> **Note:** Auth endpoints (`login`, `register`, `refresh`) run before a tenant context is resolved and should execute through a controlled auth context or separate policy when RLS is enabled.
