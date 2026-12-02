# Hisab Khata — Comprehensive Full-Stack Architecture, Code Quality & Database Audit Report

**Audit Date:** 2026-12-02 (Full Post-Fix Audit)  
**Auditor Role:** Independent Principal Software Architect, Senior Full-Stack Engineer, Database Architect, Application Security Engineer, DevOps Engineer & QA Lead  
**Scope:** Full repository (`/Volumes/Office Files/1. Projects/Hisab Khata`), covering `201` source/test files across `backend/src`, `backend/tests`, `frontend/src`, and `frontend/tests`, `28` PostgreSQL tables (`10` migrations: `0000`–`0009`), Dockerfiles, `docker-compose.yml`, and GitHub Actions CI.  
**Policy Compliance:** Zero application source files, schemas, migrations, or configs were modified during this audit pass.

---

## 1. Executive Summary

Hisab Khata is a TypeScript full-stack inventory, dual-mode POS (`SINGLE` Retail & `BULK` Wholesale), supplier/customer Baki ledger, and reporting application. Core engineering foundations—Argon2id hashing, HS256 JWT + stateful session/token revocation (`auth_runtime`), refresh token reuse detection, double-submit CSRF, magic-byte + `sharp` upload sanitization, `decimal.js` arithmetic, PostgreSQL `CHECK` constraints, and transactional idempotency (`infra.idempotency_keys`)—are well-built and all automated checks currently pass (`backend`: 8 test files / 15 tests, `typecheck`, `lint --max-warnings=0`, `build`; `frontend`: 5 unit tests, `typecheck`, `lint`, `next build`).

However, a fresh end-to-end audit of the current codebase reveals **16 remaining findings** (including **10 High** and **10 Medium** items across accounting edge cases, concurrency, scalability, and DevOps) that should be addressed before high-volume or multi-instance production deployment:

1. **Partial Return Accounting & Cost Edge Cases (`High`):** `returnSaleItems` (`sales.service.ts:949-954`) does not proportionally reduce invoice-level `discountAmount` on partial returns; `returnSaleItems` (`lines 981-1046`) and `returnPurchaseItems` (`purchases.service.ts:1166-1238`) have multi-invoice / multi-voucher cash-refund sync gaps; and `voidPurchaseReceive` / `returnPurchaseItems` can clamp `weightedAvgCost` to `0.00` while `currentStock > 0`.
2. **Report `saleMode` Revenue Calculation (`High`):** `getProfitAndVarianceReport` (`reports.service.ts:389-391`) sums gross `saleItems.lineTotal` when `saleMode` is filtered vs. net `sales.totalAmount` when unfiltered.
3. **Auth Concurrency & Per-Request DB Overhead (`High`):** `loginWithPassword` (`auth.service.ts:96-110`) increments `failedAttempts` non-atomically; `authenticateMiddleware` + `rbac.ts` run 5 DB queries per authenticated request against a `max: 20` pool.
4. **Deployment & Scaling Gaps (`High`):** `backend/Dockerfile` (`npm ci --omit=dev`) excludes `drizzle-kit` needed for `db:migrate`; `RateLimiterMemory` and `STORAGE_DRIVER=local` block horizontal scaling.
5. **Frontend POS Customer Prop & Selector Caps (`Medium`):** `PosParts.tsx:519-528` passes `hint` instead of `sublabel` to `SearchableSelect`, and 8 selectors still use client-side filtering over `limit: 50/100` without `onSearchChange`.

---

## 2. Actual Technology Stack & Scope

- **Backend:** Node.js 22 (ESM), TypeScript `^5.8.3`, Express 5 (`^5.1.0`), PostgreSQL 18 + Drizzle ORM `^0.44.5`, `zod ^4.0.0`, `decimal.js ^10.5.0`, `argon2`, `jsonwebtoken`, `helmet`, `rate-limiter-flexible`, `sharp`, `vitest ^3.2.4` + `supertest`.
- **Frontend:** Next.js `16.4.6` (App Router, Webpack build), React `19.1.0`, TypeScript `^5.8.3` (`strict: true`, `noUncheckedIndexedAccess: true`), `@tanstack/react-query ^5.72.2`, Tailwind CSS `^4.1.6`, `node --experimental-strip-types --test`.
- **Database (`28` tables across `3` schemas):** `public` (domain/RBAC tables), `auth_runtime` (`sessions`, `revoked_access_tokens`), `infra` (`idempotency_keys`).

---

## 3. Verified Strengths & Completed Remediations

- **Auth & Routing:** `proxy.ts:1-58`, `useAuth.tsx:1-160`, `layout.tsx:1-72`, `login/page.tsx:1-226`, and `apiClient.ts:1-152` handle cookie-based auth, single-flight 401 refresh + rotated `hk_csrf` retry, and `/login?reauth=1` stale-cookie cleanup without redirect loops.
- **Schema Consistency (`0000`–`0009`):** `users.ts` (`auth_runtime`), `idempotency.ts` (`infra`), `purchases.ts` (`purchase_returns`, `purchase_return_items`), `sales.ts` (`sale_returns`, `sale_return_items`), and `stockMovements.ts` (`PURCHASE_RETURN_OUT`) match the SQL migrations.
- **UI Fixes Verified:** `categories/page.tsx` loads initial tab data (`enabled: activeTab === "categories"`); `reports/page.tsx` uses `isTabReady`; `DatePicker.tsx` / `SearchableSelect.tsx` resolved nested buttons; `globals.css` includes `-webkit-backdrop-filter`.

---

## 4. Detailed Remaining Findings

### High

1. **AUDIT-R01 (`High`) — Unproportioned Invoice Discount on Partial Sales Return**
   - **Location:** `backend/src/modules/sales/sales.service.ts:949-954`
   - **Evidence:** `nextDiscount` is capped at `remainingSubtotal` rather than scaled proportionally with returned subtotal.
   - **Impact:** On discounted invoices, partial returns can leave `nextTotal = 0.00` while the customer retains unreturned goods.
   - **Fix:** Scale `nextDiscount = remainingSubtotal.div(oldSubtotal).mul(oldDiscount)` (or require full-return/explicit discount adjustment).

2. **AUDIT-R02 (`High`) — Multi-Invoice / Multi-Voucher Cash Refund Sync Drift**
   - **Location:** `backend/src/modules/sales/sales.service.ts:981-1046`; `backend/src/modules/purchases/purchases.service.ts:1166-1238`
   - **Evidence:** `returnPurchaseItems` skips payment/allocation adjustments unless `allocRows.length === 1 && payAllocs.length === 1`, while `returnSaleItems` mutates multi-invoice `customerPayments.amount` without updating notes or issuing a refund voucher.
   - **Impact:** Ledger totals between `purchases`/`sales` and `supplier_payments`/`customer_payments` can drift when multiple vouchers or multi-invoice allocations exist.
   - **Fix:** Introduce explicit refund/credit-note ledger adjustments or enforce uniform allocation adjustment across all linked vouchers.

3. **AUDIT-R03 (`High`) — `weightedAvgCost` Clamps to `0.00` on Purchase Void / Return**
   - **Location:** `backend/src/modules/purchases/purchases.service.ts:799-805, 1043-1047`
   - **Evidence:** `prevTotalValue - voidedValue` (or `retAmt`) can be `<= 0` when cheaper earlier stock was sold first, clamping `weightedAvgCost` to `0.00` even though `currentStock > 0`.
   - **Fix:** Recompute WAC from remaining unconsumed `COMPLETED` purchase lots (or maintain FIFO/lot-layer cost tracking).

4. **AUDIT-R04 (`High`) — `saleMode` Filter Inflates Revenue in Profit & Variance Report**
   - **Location:** `backend/src/modules/reports/reports.service.ts:389-391`
   - **Evidence:** Unfiltered `totalRevenueDec` sums net `sales.totalAmount`, while `saleMode`-filtered `totalRevenueDec` sums gross `saleItems.lineTotal` (ignoring `sales.discountAmount`).
   - **Fix:** Allocate invoice-level `discountAmount` proportionally when filtering by `saleMode`.

5. **AUDIT-R05 (`High`) — Non-Atomic `failedAttempts` Increment Race Condition**
   - **Location:** `backend/src/modules/auth/auth.service.ts:96-110`
   - **Evidence:** Reads `user.failedAttempts` and writes `user.failedAttempts + 1` outside a row lock or atomic SQL update.
   - **Fix:** Use atomic SQL `SET failed_attempts = failed_attempts + 1, locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN ... END ... RETURNING ...`.

6. **AUDIT-R06 (`High`) — 5 Database Queries Per Authenticated Request**
   - **Location:** `backend/src/middleware/authenticate.ts:50-100`, `backend/src/common/utils/rbac.ts:10-24`
   - **Evidence:** Every API request runs 5 sequential/parallel queries against `max: 20` connections (`database.ts:10`).
   - **Fix:** Consolidate user/role/session checks or add short-TTL in-memory/Redis permission caching invalidated on role/override/session changes.

7. **AUDIT-R07 (`High`) — Production `backend/Dockerfile` Excludes `drizzle-kit` for Migrations**
   - **Location:** `backend/Dockerfile:13-22`, `backend/package.json:53`
   - **Evidence:** `npm ci --omit=dev` omits `drizzle-kit` and `tsx`, preventing `npm run db:migrate` from running inside the production container.
   - **Fix:** Add a programmatic Drizzle `migrate()` entrypoint (`node dist/db/migrate.js`) using `drizzle-orm/node-postgres/migrator`.

8. **AUDIT-R08 (`High`) — Single-Instance `RateLimiterMemory`, Local Storage & `/auth/refresh` Rate Limit**
   - **Location:** `backend/src/middleware/rateLimiter.ts:6-24`, `backend/src/app.ts:39`, `backend/src/modules/auth/auth.routes.ts:110`, `backend/src/config/env.ts:63-68`
   - **Evidence:** Process-local `RateLimiterMemory`, local-only file storage (`s3` exits at startup), and no dedicated rate limiter on `POST /api/v1/auth/refresh`.
   - **Fix:** Add Redis-backed rate limiting, S3 `StorageProvider`, and a dedicated refresh limiter when scaling horizontally.

---

### Medium

9. **AUDIT-R09 (`Medium`) — Broken `hint` Prop on POS Customer `SearchableSelect`**
   - **Location:** `frontend/src/features/sales/PosParts.tsx:519-528`
   - **Evidence:** Passes `hint` instead of `sublabel` (expected by `SearchableOption`), silently dropping customer phone & Baki metadata in POS.

10. **AUDIT-R10 (`Medium`) — 8 Frontend `SearchableSelect`s Still Un-wired for Server Search**
    - **Location:** `purchases/page.tsx:52-55,314-324`; `purchases/new/page.tsx:87-97,381-392`; `StockInFormParts.tsx:94-104`; `pos/page.tsx:90-93`; `CollectBakiModal.tsx:55-59`; `MultiReceivePayModal.tsx:55-59`; `SaleReturnModal.tsx:37-45`; `PurchaseReturnModal.tsx:37-45`; `products/page.tsx:58-66`
    - **Fix:** Wire `onSearchChange` on these selectors just as done on `sales/page.tsx` and `payments/page.tsx`.

11. **AUDIT-R11 (`Medium`) — Missing Idempotency on `voidSale` & `voidPurchaseReceive`**
    - **Location:** `backend/src/modules/sales/sales.routes.ts:105-111`, `sales.service.ts:528-669`; `backend/src/modules/purchases/purchases.routes.ts:172-178`, `purchases.service.ts:724-904`
    - **Fix:** Add `requireIdempotencyHeader` + `claimIdempotencyInTx` / `completeIdempotencyInTx`.

12. **AUDIT-R12 (`Medium`) — Destructive `0009` Migration & Pre-Transaction File Writes**
    - **Location:** `backend/src/db/migrations/0009_mysterious_human_fly.sql:41-43`; `backend/src/modules/purchases/purchases.service.ts:528-647`
    - **Evidence:** `0009` drops/recreates `sessions`, `revoked_access_tokens`, `idempotency_keys` instead of `ALTER TABLE ... SET SCHEMA ...`; `addAttachmentsToPurchase` writes files to disk before checking attachment limits/idempotency.

13. **AUDIT-R13 (`Medium`) — `csrfGuard.ts` vs `cors.ts` Swagger Origin & `server.ts` Startup Purge**
    - **Location:** `backend/src/middleware/csrfGuard.ts:29`, `backend/src/server.ts:20-33`, `backend/src/config/env.ts:37-39`, `backend/src/modules/reports/reports.service.ts:505-520,586-626`, `docker-compose.yml:1-37`
    - **Evidence:** `csrfGuard` checks only `env.allowedOrigins` (not Swagger's dev `localhost:${PORT}` fallback); `server.ts` cleanup runs only every 6h; `getBusinessReports` has 4 unbounded queries; `docker-compose.yml` lacks `backend`/`frontend` services and persistent storage volume.

---

### Low / Info

14. **AUDIT-R14 (`Low`) — Sales Return Movement Type, Delete Pre-Read & Top-Level Category Uniqueness**
    - `sales.service.ts:815` logs `SALE_VOID_IN` on partial returns instead of `SALE_RETURN_IN`; `purchases.service.ts:654-668` pre-reads attachment outside `tx`; `products.ts:32` `uq_categories_parent_name` lacks `NULLS NOT DISTINCT`; `drizzle.config.ts:5` points to `./dist/...`.

15. **AUDIT-R15 (`Low`) — Frontend Polish, A11y & Test Coverage**
    - Un-debounced search on `purchases`, `categories`, `customers`, `suppliers`; unused `status` filter state in `sales/page.tsx:37`; `DataTable` `<tr>` lacks `tabIndex={0}`/`onKeyDown` when `onRowClick` is set; missing `aria-label` on filter inputs in `sales/page.tsx` and `reports/page.tsx`; `frontend/tests/` has 5 unit tests and no React component/E2E tests.

16. **AUDIT-R16 (`Info`) — `Strict-Transport-Security` Emitted in HTTP Dev**
    - `frontend/next.config.ts:28-30` emits HSTS on all responses regardless of `NODE_ENV`.

---

## 5. Verification Commands and Results (Executed 2026-12-02)

- **Backend (`cd backend && npm run typecheck && npm run lint -- --max-warnings=0 && npm run build && npm test`):**
  - `tsc --noEmit`: **PASS** (`0` errors)
  - `eslint src tests --max-warnings=0`: **PASS** (`0` errors, `0` warnings)
  - `tsc -p tsconfig.json`: **PASS** (`0` errors)
  - `vitest run`: **PASS** — **8 test files passed (8/8), 15 tests passed (15/15)**
- **Frontend (`cd frontend && npm test && npm run typecheck && npm run lint && npm run build`):**
  - `node --experimental-strip-types --test tests/*.test.ts`: **PASS** — **5 tests passed (5/5)** (`0` warnings)
  - `tsc --noEmit`: **PASS** (`0` errors)
  - `eslint src`: **PASS** (`0` errors, `0` warnings)
  - `next build --webpack`: **PASS** (`18` routes compiled cleanly)

---

## 6. Final Technical Verdict

| Area | Evaluation | Notes |
|---|---|---|
| Backend Architecture | **PASS WITH OBSERVATIONS** | Clean modular boundaries; `authenticate` DB query count needs caching at scale. |
| Backend Code Quality | **PASS WITH OBSERVATIONS** | `0` lint warnings, strict TS; return accounting edge cases (`AUDIT-R01`–`R04`) remain. |
| Frontend Architecture | **PASS WITH OBSERVATIONS** | Clean App Router + React Query; 8 selectors still need `onSearchChange`. |
| Frontend Code Quality | **PASS WITH OBSERVATIONS** | `PosParts.tsx` `hint` prop bug (`AUDIT-R09`) and minor un-debounced searches (`AUDIT-R15`). |
| UI/UX Implementation | **NOT VERIFIED** | Live browser viewport rendering not executed in this read-only pass. |
| Database Design | **PASS WITH OBSERVATIONS** | `28` normalized tables, `auth_runtime`/`infra` schemas, `CHECK` constraints; `0009` was destructive (`CASCADE`). |
| Database Performance | **PASS WITH OBSERVATIONS** | Key indexes present; 5 queries/request in `authenticate` + 4 unbounded report queries. |
| API Architecture | **PASS WITH OBSERVATIONS** | Consistent contracts; `voidSale` and `voidPurchaseReceive` lack idempotency. |
| Application Security | **PASS WITH OBSERVATIONS** | Strong auth/CSRF/uploads; `failedAttempts` race (`AUDIT-R05`) and single-node `RateLimiterMemory`. |
| Performance | **PASS WITH OBSERVATIONS** | Fast local responses; `authenticate` DB calls & unbounded report queries are scaling limits. |
| Scalability | **NEEDS IMPROVEMENT** | Local storage, `RateLimiterMemory`, and 5-query auth middleware limit horizontal scaling. |
| DevOps & Deployment | **NEEDS IMPROVEMENT** | `backend/Dockerfile` omits `drizzle-kit` for migrations; `docker-compose.yml` incomplete. |
| Testing & QA | **PASS WITH OBSERVATIONS** | Backend integration suite is strong (`15/15`); frontend needs component/E2E tests. |
| Cross-Layer Integration | **PASS WITH OBSERVATIONS** | Auth/cookies/returns aligned; `PosParts.tsx` `hint` mismatch (`AUDIT-R09`). |
| Production Readiness | **NEEDS IMPROVEMENT** | Fix `AUDIT-R01`–`R05`, `R07`, and `R09` before production rollout; address `R06`/`R08` before multi-replica scaling. |
