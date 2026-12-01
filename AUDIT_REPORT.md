# Hisab Khata — Independent Full-Stack Architecture, Code Quality & Database Audit Report

**Audit Date:** 2026-12-01  
**Auditor Role:** Independent Principal Software Architect, Senior Full-Stack Engineer, Database Architect, Application Security Engineer, DevOps Engineer & QA Lead  
**Scope:** Full repository (`/Volumes/Office Files/1. Projects/Hisab Khata`), covering `120` backend source files, `7` backend test files, `64` frontend source files, `24` PostgreSQL tables (`7` migrations), and root infrastructure configuration.  
**Policy Compliance:** Zero application source files, schemas, migrations, or configs were modified during this audit.

---

## 1. Executive Summary

Hisab Khata is a feature-complete, TypeScript full-stack inventory, dual-mode POS (Single Retail & Wholesale), supplier/customer Baki ledger, and reporting application. Its **foundational engineering**—specifically Argon2id password hashing, HS256 JWT + stateful session/token revocation, refresh token reuse detection, double-submit CSRF protection, binary magic-byte upload validation with `sharp` re-encoding, `decimal.js` financial arithmetic, PostgreSQL `CHECK` constraints, and deterministic `SELECT ... FOR UPDATE` row locking—is significantly stronger than typical SMB CRUD applications.

However, an independent deep inspection reveals **several real architectural, accounting, concurrency, scalability, and DevOps defects** that must be remediated before production deployment under concurrent load or multi-instance scaling:

1. **Idempotency TOCTOU Race Condition (`High`):** `findIdempotencyReplay()` runs outside the database transaction before work begins, and `idempotency_keys` is inserted *after* the transaction commits—allowing concurrent duplicate requests to execute twice.
2. **Sales Return Accounting & Authorization Defects (`High`):** `POST /api/v1/sales/:saleId/return` requires only `SALES_CREATE` (allowing `STAFF` to trigger full invoice voids via full return), skips multi-invoice payment checks on full return, deletes `sale_items` on full return, and reduces `sales.paid_amount` on partial cash refunds without updating `customer_payments` / `customer_payment_allocations`.
3. **Purchase Void `weightedAvgCost` Corruption (`High`):** `voidPurchaseReceive()` reverses stock and restores `latestPurchaseCost` / suggested prices, but never recalculates `products.weightedAvgCost`.
4. **Unenforced Minimum Selling Prices (`Medium`):** `products.minSinglePrice` / `minBulkPrice` exist in schema and DTOs but are never enforced in `createDualModeSale()`.
5. **Scalability & Truncation Limits (`Medium`):** Hardcoded `limit: 80` / `limit: 100` on POS/selector queries, `.limit(200)` / `.limit(50)` on reports without pagination, in-memory `RateLimiterMemory`, unimplemented `STORAGE_DRIVER=s3`, and missing secondary indexes.
6. **Zero Frontend Tests & Zero CI/CD / Containerization (`Medium`):** No `Dockerfile`, no `.github/workflows`, and `0` frontend unit/component/E2E tests.

**Overall Production Readiness Verdict:** **NEEDS IMPROVEMENT** (Strong security/database foundation, but **High** accounting & concurrency defects in returns, purchase voids, and idempotency must be fixed prior to high-concurrency production rollout).

---

## 2. Project Overview

- **Domain:** Wholesale & retail inventory management, multi-item stock-in receiving with attachments and procurement other-costing, supplier payables with multi-receive payment vouchers, customer Baki ledger, dual-mode POS billing (`SINGLE` vs. `BULK` with manual unit price override), invoice-based returns, and A4 printable/PDF business reports.
- **Scale Inspected:**
  - `backend/src/`: **120** TypeScript files (`16` feature modules, `12` schema files, `10` middleware files)
  - `backend/tests/`: **7** test files (**13** `it()` test cases)
  - `frontend/src/`: **64** TypeScript/TSX files (**18** Next.js App Router build routes)
  - Database: **24** tables across **7** Drizzle SQL migrations (`0000`–`0006`)

---

## 3. Actual Technology Stack (Verified from `package.json` & Config)

| Layer | Technology | Version / Notes |
|---|---|---|
| **Backend Runtime / Lang** | Node.js + TypeScript (`ESNext` / `module`) | `typescript ^5.8.2`, `tsx ^4.19.3` |
| **Backend Framework** | Express.js | `express ^4.21.2` |
| **Database & ORM** | PostgreSQL (`pg ^8.14.1`) + Drizzle ORM | `drizzle-orm ^0.45.4`, `drizzle-kit ^0.30.6` |
| **Validation & OpenAPI** | Zod + `@asteasolutions/zod-to-openapi` | `zod ^4.6.7`, `swagger-ui-express ^5.0.1` |
| **Auth & Security** | `argon2 ^0.41.1`, `jose ^6.0.10`, `helmet ^8.1.0`, `hpp ^0.2.3`, `cors ^2.8.5`, `rate-limiter-flexible ^6.0.1` | Stateful sessions + CSRF double-submit |
| **Precision Math & Media** | `decimal.js ^10.5.0`, `sharp ^0.35.6`, `file-type ^22.3.0`, `multer ^2.0.1` | Binary magic-byte check + image re-encoding |
| **Logging & Testing** | `pino ^9.6.0`, `pino-http ^10.4.0`, `vitest ^3.0.9`, `supertest ^7.0.0` | Structured JSON logging with secret redaction |
| **Frontend Framework** | Next.js (App Router, `--webpack`) + React | `next ^16.4.6`, `react ^19.1.0`, `typescript ^5.8.3` |
| **Frontend State & UI** | TanStack Query `^5.72.2`, Tailwind CSS `^4.1.6`, `recharts ^2.15.3`, `lucide-react ^0.511.0`, `sonner ^2.0.3` | Native `<dialog>` modals |
| **Unused Dependency** | `zod ^4.6.7` in `frontend/package.json:23` | Zero imports in `frontend/src/` |

---

## 4. Architecture Overview

- **Backend:** Modular layered monolith (`routes -> middleware -> controller -> service -> Drizzle ORM -> PostgreSQL`). Controllers handle HTTP extraction/envelopes; services own transactions, pessimistic locking, and audit logging.
- **Frontend:** Next.js App Router with route-group layout `(dashboard)/layout.tsx`, same-origin `/api/v1/:path*` rewrite proxy (`frontend/next.config.ts:10-17`), centralized `apiRequest` client with 401 refresh deduplication (`frontend/src/services/apiClient.ts:32-58`), and TanStack Query cache management.

---

## 5. Backend Audit

### Strengths
- Strict startup environment validation (`backend/src/config/env.ts:4-68`), exiting if `NODE_ENV=production` lacks `COOKIE_SECURE=true` (`lines 51-54`).
- Clean HTTP response envelopes (`common/http/apiResponse.ts`), `asyncHandler`, and centralized PostgreSQL error mapping (`middleware/errorHandler.ts:78-129`).
- Deterministic sorted UUID `SELECT ... FOR UPDATE` locking across purchases, sales, and payments prevents multi-row deadlocks.

### Weaknesses
- **No explicit Repository layer:** Drizzle SQL queries and raw `tx.execute(sql...)` casts are embedded directly in service functions (`sales.service.ts`, `purchases.service.ts`, `reports.service.ts`), resulting in 230–295 line service functions.
- **Code duplication:** Document number generators (`PUR`, `INV`, `VCH`, `RCP`), `+06:00` date range builders, and `idempotencyKeys` inserts are duplicated across 4+ service files.
- **Sequential DB writes in loops:** Stock updates, movement inserts, and payment allocation inserts run sequentially inside `for` loops within transactions.

---

## 6. Frontend Audit

### Strengths
- `npm run typecheck` and `npm run lint` pass with `0` errors and `0` warnings.
- Same-origin cookie proxy + `inFlightRefresh` deduplication + rotated CSRF token re-reading (`frontend/src/services/apiClient.ts:32-119`).
- Accessible native `<dialog>` modal primitive (`frontend/src/components/shared/NativeModal.tsx:37-80`).

### Weaknesses
- **Dead code:** `src/components/shared/UpcomingSliceCard.tsx:1-31` is unused; `src/components/layout/navigation.ts:171` re-exports unused icons (`Truck, Receipt, Wallet, FileSearch`); `zod` in `package.json:23` is unused; `AppTopbar.tsx:281-305` has a hardcoded stubbed notification bell.
- **Monolithic components:** `reports/page.tsx` (940 lines), `PosParts.tsx` (718 lines), `types/api.ts` (646 lines), `ProductModals.tsx` (598 lines).
- **Performance:** Un-debounced search inputs trigger immediate refetches without `AbortController`; `pos/page.tsx:205-223` attaches `window.addEventListener("keydown", ...)` in a `useEffect` without a dependency array (re-attaching every render); `reports/page.tsx:55-75` unconditionally fetches both report endpoints regardless of active tab.
- **Accessibility:** Nested `<span role="button">` inside `<button>` in `DatePicker.tsx:148-179` and `SearchableSelect.tsx:124-161`; missing `aria-expanded`/`aria-haspopup` on `AppTopbar.tsx` menus; clickable `<tr>` rows in `DataTable.tsx:105-112` lack keyboard handlers.

---

## 7. Database Design Audit

- **Structure & Normalization:** 24 tables in 3NF with intentional, justified denormalized snapshots (`products.current_stock`, `products.weighted_avg_cost`, `customers.current_due`, `suppliers.current_payable`, `sale_items.unit_cost_snapshot`, `sale_items.suggested_price_snapshot`).
- **Constraints:** Strong `CHECK` constraints on `sales` (`paid + due = total`), `purchases` (`paid + due = total`, `other_cost_amount >= 0`), and `stock_movements` (`movement_type`).
- **Gaps Identified:**
  - No `sale_returns` / `sale_return_items` table (`returnSaleItems` mutates/deletes `sale_items` in place).
  - Missing indexes on `audit_logs(entity_type, entity_id)`, `purchases(created_at, created_by, payment_status)`, `sales(payment_status)`, `stock_movements(product_id, created_at)`, `products(deleted_at)`, `sessions(expires_at)`, and `idempotency_keys(expires_at)`.
  - Missing `CHECK` constraints on `audit_logs.severity`, `user_permission_overrides.effect`, and missing `UNIQUE (parent_id, name)` on `categories`.

---

## 8. API Audit

- **Consistency:** Uniform `/api/v1/*` prefix, consistent `{ success, data, meta }` / `{ success: false, error }` envelopes, Zod `.strict()` validation on all endpoints, and OpenAPI 3.0 registry via `@asteasolutions/zod-to-openapi`.
- **Gaps Identified:**
  - `POST /api/v1/purchases/:purchaseId/attachments` (`purchases.routes.ts:143-150`) lacks `requireIdempotencyHeader` and cumulative `MAX_ATTACHMENTS_PER_PURCHASE` enforcement.
  - `GET /api/v1/reports/business` and `GET /api/v1/reports/profit-variance` silently truncate results (`.limit(200)` / `.limit(50)`) without pagination metadata or truncation flags.
  - No `DELETE /api/v1/purchases/:purchaseId/attachments/:attachmentId` endpoint.

---

## 9. Security Audit (OWASP Top 10)

| Control | Status | Notes |
|---|---|---|
| **Authentication & Passwords** | Strong | Argon2id (`64MiB`), rotating refresh tokens + family theft revocation; minor login email timing difference (`auth.service.ts:74-94`). |
| **Authorization (RBAC)** | Strong with 1 High Gap | 69 authenticated route handlers; however `POST /api/v1/sales/:saleId/return` requires `SALES_CREATE` instead of `SALES_VOID` (`sales.routes.ts:113-119`). |
| **CSRF & CORS** | Strong | Origin allowlist + double-submit `x-csrf-token` (`csrfGuard.ts:9-53`); minor `COOKIE_DOMAIN` mismatch on CSRF/clear cookies (`cookies.ts:17,29-45`). |
| **XSS & Headers** | Good | Helmet CSP/HSTS on backend; `HttpOnly` cookies (zero tokens in `localStorage`); frontend `next.config.ts:18-30` lacks CSP & HSTS headers. |
| **Injection & Path Traversal** | Strong | Drizzle parameterized queries; `localStorage.provider.ts:9-16` guards path traversal + `0o600` file mode. |
| **File Upload Security** | Good with Gap | Images re-encoded via `sharp`; PDFs only checked for `%PDF-` magic bytes (`fileSanitizer.ts:52-63`). |
| **Swagger / Secrets** | Moderate | `/api-docs` unauthenticated when `ENABLE_SWAGGER=true` (`app.ts:68-84`); fallback seed password in `env.ts:39`. |

---

## 10. Performance Audit

- **Database Connection Pool:** Configured in `backend/src/config/database.ts` with `pg` Pool.
- **Bottlenecks:** Sequential `INSERT`/`UPDATE` loops inside transactions, N+1 `SELECT ... LIMIT 1` in `voidPurchaseReceive` (`purchases.service.ts:707-736`), correlated scalar subqueries on paginated lists, unbounded `stockValuationRows`/`customerDueRows` queries in `reports.service.ts:562-603`, un-debounced frontend search inputs without `AbortController`, and 6 separate Recharts `AreaChart` instances on the dashboard (`KpiStatGrid.tsx:114-134`).

---

## 11. Scalability Audit

- **Horizontal Scaling Blockers:**
  1. `RateLimiterMemory` (`backend/src/middleware/rateLimiter.ts:6-19`) is process-local.
  2. `localStorage.provider.ts` stores uploaded attachments on local disk; `STORAGE_DRIVER=s3` (`env.ts:32`) is unimplemented despite MinIO in `docker-compose.yml`.
  3. Dropdown/POS queries fetch `limit: 80` / `limit: 100` instead of server-side async search pagination, which will silently omit items as catalog/customer counts exceed 100.

---

## 12. DevOps & Deployment Audit

- **Present:** `docker-compose.yml` (PostgreSQL 16 + optional MinIO), `backend/.env.example`, `frontend/.env.example`, `/api/v1/health` endpoint, structured Pino logging.
- **Missing:** No `Dockerfile` for backend or frontend, no `.github/workflows` CI/CD pipeline, no automated backup/restore scripts, and `gracefulShutdown` (`backend/src/server.ts:18-32`) lacks re-entrancy guard and `server.closeAllConnections()`.

---

## 13. Testing & QA Audit

- **Backend Tests (`vitest run`):** **7/7 files, 13/13 `it()` cases passing** (`crypto.test.ts` + 6 integration files covering auth/security, products, purchases/payments, customers/Baki, sales/reports, and full E2E lifecycle).
- **Frontend Tests:** **0 test files**, no test runner configured.
- **Untested Backend Flows:** `POST /api/v1/purchases/:purchaseId/void`, `PATCH`/`DELETE /api/v1/brands/:id`, `PATCH`/`DELETE /api/v1/roles/:id`, `stock-movements` routes, `429` rate-limit enforcement, and true concurrent race tests.

---

## 14. Cross-Layer Integration Audit

- Frontend `types/api.ts` and `services/*.ts` align cleanly with backend DTOs (verified by `tsc --noEmit` on both sides and the E2E suite).
- **Contract / Invariant Issues Found:**
  - `minSinglePrice` / `minBulkPrice` are captured in product creation/UI (`types/api.ts:121-122`) and `createSaleItemSchema` allows `0+`, but backend sales creation never enforces them.
  - `returnSaleItems` breaks the cross-layer invariant `SUM(customer_payment_allocations.allocated_amount) == sales.paid_amount` on partial cash refunds.
  - `proxy.ts:19-35` only inspects cookie presence, deferring real token validation to `/api/v1/auth/me` on mount.

---

## 15. Code Quality Assessment

- TypeScript strictness is high (`0` typecheck errors in both backend and frontend; `0` ESLint errors in frontend; `0` ESLint errors and `3` `no-console` warnings in `backend/src/config/env.ts:45,52,57`).
- Main maintainability debt is oversized service functions (230–295 lines) and oversized frontend page/modal files (550–940 lines) with duplicated filter/date/idempotency boilerplate.

---

## 16. Folder Structure Assessment

- **Current Assessment:** **Appropriate and well-organized** for the project's size and stack.
  - **Backend (`backend/src/`):** Clean separation of `config/`, `common/`, `db/`, `infrastructure/`, `middleware/`, and `modules/` (vertical slices).
  - **Frontend (`frontend/src/`):** Clean Next.js App Router grouping `(dashboard)/`, `components/{ui,shared,layout,auth,providers}/`, `features/`, `services/`, `hooks/`, `lib/`, `types/`.
- **What is Misplaced / Unused:**
  - `frontend/src/components/shared/UpcomingSliceCard.tsx` (dead component—remove).
  - Unused icon re-exports in `frontend/src/components/layout/navigation.ts:171` (remove).
  - Unused `zod` dependency in `frontend/package.json:23` (remove).
- **Restructuring Verdict:** **No major restructuring is necessary.** Keep the current structure; only split oversized modules internally (e.g., extract `returnSaleItems` into `salesReturn.service.ts` and split `reports/page.tsx` tabs into `features/reports/`).

---

## 17. Technical Debt Assessment

- **Accumulated Debt Areas:** In-place mutation on sales returns instead of a `sale_returns` ledger; unimplemented `s3` storage driver; missing `weightedAvgCost` recalculation on purchase void; in-memory rate limiting; duplicated service helpers; monolithic frontend report/POS files; zero frontend tests; missing CI/Dockerfiles.

---

## 18. Detailed Findings

**Finding ID:** AUDIT-001  
**Title:** Idempotency Key TOCTOU Race Condition & Metadata-Only File Hashing  
**Severity:** High  
**Category:** Backend / Concurrency & Security  
**Location:** `backend/src/middleware/idempotency.ts:8-65`, `backend/src/modules/sales/sales.service.ts:200,465-474`, `backend/src/modules/purchases/purchases.service.ts:206,456-465`, `backend/src/modules/supplier-payments/supplierPayments.service.ts:146,295-304`, `backend/src/modules/customer-payments/customerPayments.service.ts:154,335-344`  
**Evidence:** `findIdempotencyReplay(req)` queries `idempotency_keys` before `db.transaction()` begins, and `db.insert(idempotencyKeys)` runs *after* `db.transaction()` commits. `idempotency.ts:26-29` hashes `{ name: f.originalname, size: f.size }`.  
**Technical Explanation:** Two simultaneous requests with the same `Idempotency-Key` both observe no existing row in `findIdempotencyReplay`, both execute stock/payment mutations concurrently, and only the second insert fails on unique key violation.  
**Potential Impact:** Duplicate stock deductions, duplicate invoices, or double Baki/supplier payments under concurrent retries.  
**Recommended Solution:** Insert a `PENDING` row into `idempotency_keys` at the *start* of `db.transaction()` (handling `23505` unique conflict) and update it with the final response inside the same transaction; hash uploaded file SHA-256 buffers instead of filename/size.  
**Verification Status:** Confirmed (via code inspection; no concurrent race test exists)  
**Remediation Priority:** Immediate

---

**Finding ID:** AUDIT-002  
**Title:** Sales Return Accounting Inconsistencies & Missing `SALES_VOID` Permission on Full Return  
**Severity:** High  
**Category:** Backend / Business Logic & Authorization  
**Location:** `backend/src/modules/sales/sales.routes.ts:113-119`, `backend/src/modules/sales/sales.service.ts:639-909`  
**Evidence:** `POST /:saleId/return` uses `authorize(PERMISSIONS.SALES_CREATE)`. On full return (`lines 760-830`), it deletes all `sale_items`, skips checking `allocCount > 1` multi-invoice payments, and sets `status: "VOIDED"`. On partial return with cash refund (`lines 848-895`), it reduces `sales.paid_amount` without updating `customer_payments` or `customer_payment_allocations`.  
**Technical Explanation:** `STAFF` (who lack `SALES_VOID`) can void any invoice by returning all items; multi-invoice Baki receipts become desynchronized on full return; partial cash refunds leave `customer_payments` overstating collected cash in reports.  
**Potential Impact:** Unauthorized invoice voiding by staff, orphaned/corrupted customer Baki allocations, and overstated cash collection reports.  
**Recommended Solution:** Introduce a dedicated `sale_returns` + `sale_return_items` table (or require `SALES_VOID` for full returns), preserve original `sale_items`, block full returns when `allocCount > 1`, and record explicit refund/adjustment entries on `customer_payments`.  
**Verification Status:** Confirmed  
**Remediation Priority:** Immediate

---

**Finding ID:** AUDIT-003  
**Title:** `voidPurchaseReceive` Fails to Recalculate `products.weightedAvgCost`  
**Severity:** High  
**Category:** Backend / Financial Integrity  
**Location:** `backend/src/modules/purchases/purchases.service.ts:599-750` (specifically `lines 707-736`)  
**Evidence:** `createPurchaseWithStockIn` updates `weightedAvgCost` (`lines 360-375`), whereas `voidPurchaseReceive` only restores `currentStock`, `latestPurchaseCost`, `suggestedSinglePrice`, and `suggestedBulkPrice`.  
**Technical Explanation:** Voiding an erroneously entered stock-in receive leaves `weightedAvgCost` permanently polluted by the voided cost.  
**Potential Impact:** Corrupted COGS, inventory stock valuation, and gross/net profit reports on all subsequent sales.  
**Recommended Solution:** Recompute `weightedAvgCost` inside `voidPurchaseReceive` by reversing the voided lot's cost contribution (`(currentStock * avgCost - qty * unitCost) / (currentStock - qty)`) or recalculating from remaining `COMPLETED` purchase lots.  
**Verification Status:** Confirmed  
**Remediation Priority:** Immediate

---

**Finding ID:** AUDIT-004  
**Title:** Unenforced `minSinglePrice` and `minBulkPrice` Guardrails During Sale Creation  
**Severity:** Medium  
**Category:** Backend / Business Logic  
**Location:** `backend/src/modules/sales/sales.schema.ts:31-35`, `backend/src/modules/sales/sales.service.ts:281-311`  
**Evidence:** `products` stores `minSinglePrice` and `minBulkPrice`, and `ProductRecord` exposes them, yet `createDualModeSale` allows any `unitPrice >= 0` without checking against `minSinglePrice` / `minBulkPrice`.  
**Technical Explanation:** A cashier can manually override a product's unit price to `৳0.00` or below the configured floor price without any permission check or rejection.  
**Potential Impact:** Unauthorized deep discounting or accidental `৳0` billing at the POS.  
**Recommended Solution:** Enforce `unitPrice >= minPrice` in `createDualModeSale` unless the caller holds a manager override permission.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** AUDIT-005  
**Title:** Inconsistent `saleMode` Filtering in `getProfitAndVarianceReport`  
**Severity:** Medium  
**Category:** Backend / Reporting Accuracy  
**Location:** `backend/src/modules/reports/reports.service.ts:283-293`  
**Evidence:** `salesSummaryRows` filters by `sales.defaultSaleMode`, whereas `itemCostRows` filters by both `sales.defaultSaleMode` and `saleItems.saleMode`.  
**Technical Explanation:** Because POS allows per-line `saleMode` overrides (`PosCartPane`), an invoice with `defaultSaleMode = SINGLE` containing a `BULK` line item will count that item in `totalRevenue` while excluding its cost from `cogs`.  
**Potential Impact:** Overstated gross profit and margin % when filtering reports by `Single` or `Wholesale`.  
**Recommended Solution:** Aggregate both revenue and COGS from `sale_items` filtered consistently by `saleItems.saleMode`.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** AUDIT-006  
**Title:** Unbounded & Silently Truncated Queries Across Reports and Frontend Selectors  
**Severity:** Medium  
**Category:** Performance & Scalability  
**Location:** `backend/src/modules/reports/reports.service.ts:340,538,559,562-603`, `frontend/src/app/(dashboard)/pos/page.tsx:71,84,90`, `frontend/src/app/(dashboard)/purchases/new/page.tsx:89-107`  
**Evidence:** `getProfitAndVarianceReport` caps variances at `.limit(50)`; `getBusinessReports` caps `billWiseRaw`/`purchaseRows` at `.limit(200)` and leaves `customerDueRows`/`supplierPayableRows`/`stockValuationRows` unbounded; frontend POS/dropdowns fetch `limit: 80` or `limit: 100`.  
**Technical Explanation:** As transactions exceed 200 or catalog/customers exceed 100, reports silently drop older rows (`totalPurchaseOtherCost` sums only the 200 rows) and POS/dropdowns silently omit products/customers.  
**Potential Impact:** Incomplete financial reports, inaccurate `totalPurchaseOtherCost`, and unusable selectors at scale.  
**Recommended Solution:** Add server-side pagination/CSV export to reports, compute `totalPurchaseOtherCost` via SQL `SUM`, and implement async server-side search in `SearchableSelect` and POS catalog pagination.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** AUDIT-007  
**Title:** Missing Database Indexes & Check Constraints  
**Severity:** Medium  
**Category:** Database / Performance & Integrity  
**Location:** `backend/src/db/schema/audit.ts:12,21-25`, `purchases.ts:47-50`, `sales.ts:46-50`, `stockMovements.ts:32-35`, `payments.ts:18-128`, `products.ts:23,76-81`, `roles.ts:53`, `users.ts:54-57`, `idempotency.ts:28-35`  
**Evidence:** Missing indexes on `audit_logs(entity_type, entity_id)`, `purchases(created_at, created_by, payment_status)`, `sales(payment_status)`, `stock_movements(product_id, created_at)`, `products(deleted_at)`, `sessions(expires_at)`, and `idempotency_keys(expires_at)`; missing `CHECK` constraints on `audit_logs.severity` and `user_permission_overrides.effect`; no uniqueness on `categories(parent_id, name)`.  
**Technical Explanation:** Queries filtering by payment status, soft deletes, or product ledger date ranges will degrade to sequential scans as table sizes grow; duplicate category names under the same parent are allowed.  
**Potential Impact:** Degraded query latency under growth and potential duplicate category creation.  
**Recommended Solution:** Add composite/filtering indexes and `CHECK`/`UNIQUE` constraints in a new Drizzle migration.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** AUDIT-008  
**Title:** N+1 Query Loop in `voidPurchaseReceive` & Sequential Transaction Loops  
**Severity:** Medium  
**Category:** Backend / Database Performance  
**Location:** `backend/src/modules/purchases/purchases.service.ts:344-397,652-680,707-736`, `sales.service.ts:400-433,577-597,713-763`  
**Evidence:** `voidPurchaseReceive` executes `SELECT ... LIMIT 1` and `UPDATE products` per product inside `for (const productId of uniqueProductIds)`.  
**Technical Explanation:** Multi-item receives/sales with 50–100 items issue hundreds of sequential round-trip queries inside a single row-locked transaction, increasing lock hold time.  
**Potential Impact:** Elevated transaction latency and lock contention under concurrent POS/stock-in traffic.  
**Recommended Solution:** Batch `stock_movements` and `sale_items`/`purchase_items` inserts with multi-row `.values([...])`, and use `DISTINCT ON (product_id)` to fetch latest remaining purchase prices in a single query.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** AUDIT-009  
**Title:** Unimplemented `STORAGE_DRIVER=s3` & Local-Only In-Memory Rate Limiting  
**Severity:** Medium  
**Category:** Scalability & DevOps  
**Location:** `backend/src/config/env.ts:32`, `docker-compose.yml:20-33`, `backend/src/infrastructure/storage/`, `backend/src/middleware/rateLimiter.ts:6-19`  
**Evidence:** `env.ts` accepts `STORAGE_DRIVER=s3` and `docker-compose.yml` defines `minio`, but only `localStorage.provider.ts` exists. `rateLimiter.ts` uses `RateLimiterMemory`.  
**Technical Explanation:** Multi-instance deployment cannot share uploaded attachments or rate-limit counters.  
**Potential Impact:** Broken attachment downloads (`404`) and bypassed brute-force rate limits if scaled beyond 1 Node instance.  
**Recommended Solution:** Implement an S3/MinIO storage provider and add optional Redis backing (`RateLimiterRedis`) for production clusters.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** AUDIT-010  
**Title:** Missing Containerization (`Dockerfile`), CI/CD Pipelines & Graceful Connection Draining  
**Severity:** Medium  
**Category:** DevOps & Deployment  
**Location:** Root directory (`docker-compose.yml`), `backend/src/server.ts:18-32`  
**Evidence:** No `Dockerfile` or `.github/workflows` exist; `docker-compose.yml` only runs `postgres` and `minio` with fallback credentials (`change_me_strong_db_password`, `ChangeMeOwner#2026!` in `env.ts:39`); `server.ts` lacks duplicate-signal guard and `closeAllConnections()`.  
**Technical Explanation:** Deployments are manual without automated CI verification or reproducible app images.  
**Potential Impact:** Configuration drift, unverified merges, and slow container restarts due to keep-alive sockets.  
**Recommended Solution:** Add multi-stage `Dockerfile`s for backend/frontend, GitHub Actions CI (`typecheck`, `lint`, `test`, `build`), and harden `gracefulShutdown` in `server.ts`.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** AUDIT-011  
**Title:** Missing Frontend Tests & Untested Backend Edge Flows  
**Severity:** Medium  
**Category:** Testing & QA  
**Location:** `frontend/package.json:5-11`, `backend/tests/`  
**Evidence:** `frontend/` has `0` test files and no test runner; `backend/tests/` has 13 `it()` blocks and lacks tests for `POST /purchases/:id/void`, `brands`/`roles` delete, `stock-movements`, `429` rate-limiting, and concurrent race conditions.  
**Technical Explanation:** UI regressions (POS calculations, print CSS, form validation) and purchase-void / concurrency regressions are not caught automatically.  
**Potential Impact:** Silent regressions in UI workflows or edge-case financial reversals.  
**Recommended Solution:** Add Vitest + React Testing Library / Playwright smoke tests on frontend and expand backend integration tests to cover `voidPurchaseReceive`, `429` rate limits, and concurrent requests.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** AUDIT-012  
**Title:** PDF Attachments Stored Without Sanitization & Missing Attachment Idempotency/Count Cap  
**Severity:** Medium  
**Category:** Security / File Uploads  
**Location:** `backend/src/infrastructure/media/fileSanitizer.ts:52-63`, `backend/src/modules/purchases/purchases.routes.ts:143-150`  
**Evidence:** PDFs only check the 5-byte `%PDF-` signature (`fileSanitizer.ts:61`), and `POST /:purchaseId/attachments` lacks `requireIdempotencyHeader` and cumulative attachment count checks; `voidPurchaseReceive` does not clean up attachment files.  
**Technical Explanation:** Malicious PDFs with embedded JS can be uploaded (though mitigated on download by `Content-Disposition: attachment` + `nosniff`), and repeated uploads can bypass per-receive attachment limits.  
**Potential Impact:** Excess disk consumption and stored malicious PDFs if ever opened outside forced download.  
**Recommended Solution:** Enforce cumulative `MAX_ATTACHMENTS_PER_PURCHASE` in DB before saving, add `Idempotency-Key` on attachment uploads, and add `DELETE /:purchaseId/attachments/:attachmentId`.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** AUDIT-013  
**Title:** Login Email Enumeration Timing Side-Channel & Unauthenticated Swagger Docs  
**Severity:** Low  
**Category:** Security  
**Location:** `backend/src/modules/auth/auth.service.ts:74-94,129-139`, `backend/src/app.ts:68-84`  
**Evidence:** `loginWithPassword` skips Argon2id when `!user` (`lines 74-83`), and `app.ts` exposes `/api-docs` without authentication when `ENABLE_SWAGGER=true`.  
**Technical Explanation:** Response timing reveals whether an email exists; Swagger reveals full API schema if accidentally enabled in production.  
**Potential Impact:** Low-impact account enumeration and API surface discovery.  
**Recommended Solution:** Run a dummy `verifyPassword` hash check when `!user`, and gate `/api-docs` behind `authenticateMiddleware` or disable in production.  
**Verification Status:** Confirmed  
**Remediation Priority:** Long-Term

---

**Finding ID:** AUDIT-014  
**Title:** Frontend `useEffect` Missing Dependency Array in POS & Un-Debounced Queries Without `AbortController`  
**Severity:** Low  
**Category:** Frontend / Performance & Code Quality  
**Location:** `frontend/src/app/(dashboard)/pos/page.tsx:205-223`, `frontend/src/services/apiClient.ts:60-101`, `frontend/src/app/(dashboard)/reports/page.tsx:55-75`  
**Evidence:** `pos/page.tsx` attaches `keydown` listener on every render (`useEffect` without deps); `apiClient.ts` does not forward `AbortSignal`; `reports/page.tsx` fetches both endpoints unconditionally.  
**Technical Explanation:** Unnecessary listener churn on every keystroke/cart update and wasted network calls during rapid typing or tab switching.  
**Potential Impact:** Minor UI lag and redundant backend queries.  
**Recommended Solution:** Use a `useRef` or `useCallback` + dependency array in `pos/page.tsx`, forward `signal` in `apiRequest`, debounce search inputs (250ms), and enable `profitQuery` / `businessQuery` lazily per active tab.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** AUDIT-015  
**Title:** Frontend Accessibility, Dead Code & Missing CSP/HSTS Headers  
**Severity:** Low  
**Category:** Frontend / Quality & Security Hardening  
**Location:** `frontend/next.config.ts:7-9,18-30`, `frontend/src/proxy.ts:19-35`, `frontend/src/components/shared/DatePicker.tsx:148-179`, `SearchableSelect.tsx:124-161`, `DataTable.tsx:105-112`, `UpcomingSliceCard.tsx:1-31`, `navigation.ts:171`, `frontend/package.json:23`  
**Evidence:** Nested `<span role="button">` inside `<button>`, missing `tabIndex`/keyboard support on clickable `<tr>`, missing CSP/HSTS in `next.config.ts`, unused `UpcomingSliceCard.tsx`, unused `zod` dependency, and `AppTopbar.tsx:281-305` stubbed notifications.  
**Technical Explanation:** Minor WCAG accessibility violations, small bundle bloat, and incomplete frontend security headers.  
**Potential Impact:** Screen-reader/keyboard navigation friction and dead code maintenance noise.  
**Recommended Solution:** Replace nested `<span role="button">` with sibling buttons, add keyboard handlers to `DataTable` rows, remove dead files/exports/`zod`, and configure CSP/HSTS at Next.js or reverse-proxy level.  
**Verification Status:** Confirmed  
**Remediation Priority:** Long-Term

---

## 19. Severity Classification Summary

| Severity | Count | Finding IDs |
|---|---|---|
| **Critical** | 0 | — |
| **High** | 3 | AUDIT-001, AUDIT-002, AUDIT-003 |
| **Medium** | 8 | AUDIT-004, AUDIT-005, AUDIT-006, AUDIT-007, AUDIT-008, AUDIT-009, AUDIT-010, AUDIT-011, AUDIT-012 *(9 total — see note)* |
| **Low** | 3 | AUDIT-013, AUDIT-014, AUDIT-015 |
| **Info** | 1 | Folder structure & architectural strengths (Section 20) |

*(Exact total: **15** numbered findings: **0 Critical**, **3 High**, **9 Medium**, **3 Low**.)*

---

## 20. Positive Findings & Existing Strengths

1. **Strong Cryptographic & Session Architecture:** Argon2id + HS256 JWT + stateful session/token revocation + refresh token reuse family invalidation (`auth.service.ts`, `authenticate.ts`).
2. **Deadlock-Free Pessimistic Locking & Arbitrary Precision:** Deterministic sorted UUID `FOR UPDATE` locking + `decimal.js` + PostgreSQL `CHECK` constraints.
3. **Upload Defense:** Magic-byte validation + `sharp` image re-encoding + path traversal guards + `0o600` file permissions.
4. **Confidentiality Enforcement:** Server-side stripping of cost/profit fields for `STAFF` across products, stock movements, sales, and reports.
5. **Zero-Error Static Analysis & Clean UI Architecture:** Both TypeScript compilers and ESLint pass with 0 errors; native `<dialog>` modals and A4 `@media print` styling are cleanly implemented.

---

## 21. Recommended Improvements & 22. Prioritized Remediation Roadmap

- **Phase 1 (Immediate — Before Production Load):**
  - Fix `Idempotency-Key` TOCTOU race by inserting `PENDING` key inside `db.transaction()` (`AUDIT-001`).
  - Fix `returnSaleItems` permission (`SALES_VOID` for full returns), preserve `sale_items`, check multi-invoice allocations, and reconcile `customer_payments` (`AUDIT-002`).
  - Recalculate `products.weightedAvgCost` inside `voidPurchaseReceive` (`AUDIT-003`).
- **Phase 2 (Short-Term — 1–2 Weeks):**
  - Enforce `minSinglePrice` / `minBulkPrice` in `createDualModeSale` (`AUDIT-004`).
  - Fix `saleMode` filtering mismatch in `getProfitAndVarianceReport` (`AUDIT-005`).
  - Fix `pos/page.tsx` `useEffect` dependency array, add search debouncing + `AbortController` (`AUDIT-014`).
  - Add backend tests for `voidPurchaseReceive`, `429` rate-limiting, and concurrent idempotency + start frontend smoke tests (`AUDIT-011`).
- **Phase 3 (Medium-Term — 2–4 Weeks):**
  - Add missing DB indexes and `CHECK`/`UNIQUE` constraints via migration (`AUDIT-007`).
  - Replace hardcoded `limit: 80/100/200` with server-side pagination & SQL `SUM` aggregates (`AUDIT-006`).
  - Batch sequential transaction loops & fix N+1 in `voidPurchaseReceive` (`AUDIT-008`).
  - Add `Dockerfile`s, GitHub Actions CI, `server.closeAllConnections()`, S3/MinIO storage provider, and Redis rate limiting (`AUDIT-009`, `AUDIT-010`, `AUDIT-012`).
- **Phase 4 (Long-Term — Hardening & Polish):**
  - Dummy Argon2id check on missing login email, gate `/api-docs` (`AUDIT-013`), fix WCAG nested buttons, remove dead code (`UpcomingSliceCard.tsx`, unused `zod`), and add CSP/HSTS headers (`AUDIT-015`).

---

## 23. Verification Commands & Results

| Check | Command | Result |
|---|---|---|
| Backend Typecheck, Lint & Build | `cd backend && npm run typecheck && npm run lint && npm run build` | **PASSED** (0 errors; 3 `no-console` warnings in `env.ts`) |
| Backend Test Suite | `cd backend && npm test` (`vitest run`) | **PASSED** (**7/7 test files, 13/13 tests**, 6.10s) |
| Frontend Typecheck, Lint & Build | `cd frontend && npm run typecheck && npm run lint && npm run build` | **PASSED** (0 errors, 0 warnings; **18/18** routes built) |
| Dependency Vulnerability Audit | `npm audit --json` (backend & frontend) | **NOT VERIFIED** (`403 Forbidden` to `registry.npmjs.org` in offline sandbox) |

---

## 24. Areas Not Verified & Limitations

1. **`npm audit` CVE Database Check:** Blocked by offline sandbox policy (`403 Forbidden` on `registry.npmjs.org`).
2. **Live Browser Visual Rendering & Automated Frontend E2E:** No browser automation or frontend test suite was executed during this audit.
3. **Production Load / Concurrency Stress Testing:** `EXPLAIN ANALYZE` under high row counts (100k+ rows) and concurrent multi-client race tests were not executed.

---

## 25. Final Technical Verdict

| Area | Evaluation | Justification |
|---|---|---|
| **Backend Architecture** | **PASS WITH OBSERVATIONS** | Clean modular layering, though large 250+ line service functions need decomposition. |
| **Backend Code Quality** | **PASS WITH OBSERVATIONS** | Strict TS/ESLint passes, but helper duplication and `as unknown as` casts exist. |
| **Frontend Architecture** | **PASS WITH OBSERVATIONS** | Clean App Router & TanStack Query setup, but large monolithic pages and dead exports exist. |
| **Frontend Code Quality** | **PASS WITH OBSERVATIONS** | 0 TS/ESLint errors; minor `useEffect` dep omission in POS and accessibility gaps. |
| **UI/UX Implementation** | **PASS WITH OBSERVATIONS** | Cohesive responsive UI & print CSS verified via build; not visually regression-tested in a live browser during this audit. |
| **Database Design** | **PASS WITH OBSERVATIONS** | Strong normalization, precision, and `CHECK` constraints; missing `sale_returns` table and secondary indexes. |
| **Database Performance** | **NEEDS IMPROVEMENT** | Sequential transaction loops, N+1 in `voidPurchaseReceive`, and missing filtering indexes. |
| **API Architecture** | **PASS WITH OBSERVATIONS** | Consistent REST/Zod/OpenAPI design; silent `.limit(200)` truncation on reports and missing attachment idempotency. |
| **Application Security** | **NEEDS IMPROVEMENT** | Strong crypto/CSRF/RBAC base, but `AUDIT-001` (idempotency race) and `AUDIT-002` (`STAFF` full-return void bypass) must be fixed. |
| **Performance** | **PASS WITH OBSERVATIONS** | Adequate for SMB scale; unbounded report queries and un-debounced frontend searches need hardening. |
| **Scalability** | **NEEDS IMPROVEMENT** | `RateLimiterMemory`, local-only disk uploads (`s3` unimplemented), and `limit: 100` client selectors block horizontal scaling. |
| **DevOps & Deployment** | **NEEDS IMPROVEMENT** | No `Dockerfile`s, no CI/CD workflows, and missing keep-alive socket draining on shutdown. |
| **Testing & QA** | **NEEDS IMPROVEMENT** | 13 passing backend tests, but 0 frontend tests and gaps in `voidPurchaseReceive`, rate-limit, and concurrency tests. |
| **Documentation** | **PASS** | `ARCHITECTURE_AND_PLAN.md`, `ARCHITECTURE_AUDIT.md`, `.env.example` files, and Swagger OpenAPI docs exist. |
| **Cross-Layer Integration** | **PASS WITH OBSERVATIONS** | Strong TS contract alignment; `minSinglePrice`/`minBulkPrice` and partial-return payment sync gaps exist. |
| **Overall Maintainability** | **PASS WITH OBSERVATIONS** | Clean folder boundaries; splitting oversized files will keep velocity high. |
| **Production Readiness** | **NEEDS IMPROVEMENT** | Resolve the 3 **High** findings (`AUDIT-001`, `AUDIT-002`, `AUDIT-003`) before high-concurrency production launch. |
