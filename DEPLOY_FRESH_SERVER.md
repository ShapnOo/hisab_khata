# Hisab Khata — Fresh Server Deployment Guide

This guide deploys **Hisab Khata** onto a clean server with **only the required system data**:
- **Permissions & System Roles** (`OWNER`, `MANAGER`, `STAFF`)
- **Initial Owner User** (from `SEED_OWNER_*` env vars)
- **Default Walk-in Customer** (required for cash-only POS retail sales)

No demo products, categories, brands, suppliers, purchases, sales, payments, or expenses are seeded — you start 100% fresh.

---

## 1. Prerequisites
- **Node.js** `22+` (`node -v`)
- **PostgreSQL** `16+` (either native or via `docker compose up -d postgres`)
- **PM2** (recommended for running backend & frontend in production):
  ```bash
  npm install -g pm2
  ```

---

## 2. Database Setup (PostgreSQL)

### Option A: Using Docker Compose
```bash
docker compose up -d postgres
```

### Option B: Native PostgreSQL
```sql
CREATE USER hisab_admin WITH PASSWORD 'CHANGE_TO_STRONG_DB_PASSWORD';
CREATE DATABASE hisab_khata OWNER hisab_admin;
```

---

## 3. Environment Configuration

### Backend (`backend/.env`)
Generate two strong 64-byte secrets first:
```bash
node -e "console.log('JWT_ACCESS_SECRET=' + require('crypto').randomBytes(48).toString('hex'))"
node -e "console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(48).toString('hex'))"
```

Create `backend/.env`:
```env
NODE_ENV=production
PORT=4000

DATABASE_URL=postgresql://hisab_admin:CHANGE_TO_STRONG_DB_PASSWORD@127.0.0.1:5432/hisab_khata

JWT_ACCESS_SECRET=PASTE_GENERATED_ACCESS_SECRET
JWT_REFRESH_SECRET=PASTE_GENERATED_REFRESH_SECRET
ACCESS_TOKEN_TTL_SECONDS=3600
REFRESH_TOKEN_TTL_DAYS=7

# Comma-separated allowed browser origins (your domain / server IP)
CORS_ALLOWED_ORIGINS=https://your-domain.com,http://YOUR_SERVER_IP:3000

# Set true if behind HTTPS (recommended), or false for plain HTTP LAN access (e.g. http://10.81.100.190:3010)
COOKIE_SECURE=false

# Initial Owner Account (created once by db:seed:prod)
SEED_OWNER_NAME=Business Owner
SEED_OWNER_EMAIL=owner@your-domain.com
SEED_OWNER_PASSWORD=ChangeMeStrongOwner#2026!

# Upload storage
UPLOAD_DIR=./uploads
MAX_UPLOAD_SIZE_MB=5

# Disable Swagger in production
ENABLE_SWAGGER=false
```

### Frontend (`frontend/.env.local`)
```env
# Server-side Next.js rewrite target (points to local backend)
API_INTERNAL_URL=http://127.0.0.1:4000
```

---

## 4. Build, Migrate & Fresh Seed (Users + Roles Only)

### Step 1: Backend Install, Build, Migrate & Seed
```bash
cd backend
npm ci
npm run build
npm run db:migrate:prod
npm run db:seed:prod
```

What `npm run db:migrate:prod` + `npm run db:seed:prod` does:
1. Applies all SQL migrations (`0000` through `0011`, creating all 29 tables including `expenses`, `challan_no/date`, `gatepass_no/date`, etc.).
2. Upserts all RBAC `permissions` and default `roles` (`OWNER`, `MANAGER`, `STAFF`).
3. Creates the initial `OWNER` user from `SEED_OWNER_EMAIL` / `SEED_OWNER_PASSWORD` (only if no owner exists yet).
4. Creates the single `Walk-in Customer` record required for cash POS billing.
5. **Does NOT** run `db:seed:demo` — all business tables remain completely empty.

### Step 2: Frontend Install & Build
```bash
cd ../frontend
npm ci
npm run build
```

---

## 5. Run in Production (PM2)

### Default Ports (`3000` / `4000`)
From the project root:
```bash
pm2 start "npm run start" --name hisab-khata-backend --cwd "./backend"
pm2 start "npm run start" --name hisab-khata-frontend --cwd "./frontend"
pm2 save
pm2 startup
```

### Custom Ports (e.g. Frontend `3010`, Backend `3011` alongside another app on `3000–3002`)
If another app already uses ports `3000–3002` and PostgreSQL is already running on `5432`:

1. **Same Postgres server, separate database** (no port conflict):
   Create a dedicated DB + user in your existing Postgres:
   ```sql
   CREATE USER hisab_admin WITH PASSWORD 'CHANGE_TO_STRONG_DB_PASSWORD';
   CREATE DATABASE hisab_khata OWNER hisab_admin;
   ```
   *(If you run a second Docker Postgres instead, set `POSTGRES_PORT=5433` in `.env` and use `:5433` in `DATABASE_URL`.)*

2. **Set `backend/.env`**:
   ```env
   PORT=3011
   DATABASE_URL=postgresql://hisab_admin:CHANGE_TO_STRONG_DB_PASSWORD@127.0.0.1:5432/hisab_khata
   CORS_ALLOWED_ORIGINS=http://YOUR_SERVER_IP:3010,https://your-domain.com
   COOKIE_SECURE=false
   ```

3. **Set `frontend/.env.local`**:
   ```env
   API_INTERNAL_URL=http://127.0.0.1:3011
   ```
   *(Rebuild frontend after changing `frontend/.env.local`: `cd frontend && npm run build`)*

4. **Start with PM2 on `3010` & `3011`**:
   ```bash
   pm2 start "npm run start" --name hisab-khata-backend --cwd "./backend"
   pm2 start "npx next start -p 3010" --name hisab-khata-frontend --cwd "./frontend"
   pm2 save
   ```

Verify both services:
```bash
curl -s http://127.0.0.1:3011/api/v1/health
pm2 status
```

---

## 6. Post-Deploy Checklist
1. Log in at `http://YOUR_SERVER_IP:3000/login` (or `https://your-domain.com/login`) with `SEED_OWNER_EMAIL` and `SEED_OWNER_PASSWORD`.
2. Go to **My Profile & Password** (`/profile`) and change the initial owner password if needed.
3. Go to **User Management & RBAC** (`/admin/users`) to create Manager/Staff accounts and customize role permissions.
4. Start adding your real **Categories & Brands**, **Products** (with **Opening Stock**), **Suppliers**, and **Customers**.

---

## Optional: Wipe Business Data on an Existing DB (Keep Users & Roles)
If you previously inserted test/demo data in the same database and want to reset it to fresh while **keeping your users, roles, permissions, and Walk-in customer**, run in `psql`:

```sql
BEGIN;
TRUNCATE TABLE
  sale_return_items,
  sale_returns,
  customer_payment_allocations,
  customer_payments,
  sale_items,
  sales,
  purchase_return_items,
  purchase_returns,
  purchase_attachments,
  supplier_payment_allocations,
  supplier_payments,
  purchase_items,
  purchases,
  stock_movements,
  expenses,
  products,
  categories,
  brands,
  suppliers,
  idempotency_keys,
  audit_logs
RESTART IDENTITY CASCADE;

DELETE FROM customers WHERE is_walk_in = false;
COMMIT;
```
