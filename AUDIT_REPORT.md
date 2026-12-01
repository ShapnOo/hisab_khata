# Hisab Khata — Independent Post-Remediation Full-Stack Architecture, Code Quality & Database Audit Report

**Audit Date:** 2026-12-02  
**Auditor Role:** Independent Principal Software Architect, Senior Full-Stack Engineer, Database Architect, Application Security Engineer, DevOps Engineer & QA Lead  
**Scope:** Full repository (`/Volumes/Office Files/1. Projects/Hisab Khata`), covering `194` files across `backend/src`, `backend/tests`, `frontend/src`, and `frontend/tests`, plus `26` PostgreSQL tables (`8` migrations: `0000`–`0007`), Dockerfiles, and GitHub Actions CI.  
**Policy Compliance:** Zero application source files, schemas, migrations, or configs were modified during this re-audit.

---

## 1. Executive Summary

Hisab Khata is a TypeScript full-stack inventory, dual-mode POS (`SINGLE` Retail & `BULK` Wholesale), supplier/customer Baki ledger, and reporting platform. Following the initial audit, the engineering team remediated the prior critical/high transactional idempotency TOCTOU race, `sale_returns` persistence & RBAC, purchase void `weightedAvgCost` reversal, `minSinglePrice`/`minBulkPrice` enforcement, report `saleMode` & `totalPurchaseOtherCost` SQL aggregation, database indexes/constraints (`0007_military_thunderbolt.sql`), Docker/CI scaffolding, frontend security headers, and baseline test suites.

All automated checks currently pass (`backend`: 8 test files / 14 tests passing, `typecheck`, `lint` with 0 errors / 4 warnings, `build`; `frontend`: 3 unit tests passing, `typecheck`, `lint`, `next build` passing).

However, an independent post-remediation re-audit identified **15 remaining defects and architectural risks**—including **4 High** and **7 Medium** findings—that prevent an unconditional production sign-off:

1. **Reports Tab Filter Hang (`High`):** In `frontend/src/app/(dashboard)/reports/page.tsx:55-75,222`, `profitQuery` and `businessQuery` are conditionally enabled by `activeTab`, yet line 222 still gates rendering on `!pv || !biz || !totals`. Changing date/mode filters on non-`pnl` tabs leaves the disabled query undefined and traps the UI on `"Loading report data..."`.
2. **Hardcoded Selector & POS Truncation (`High`):** Dropdowns and POS catalog fetches remain capped at `limit: 50` / `80` / `100` across `pos/page.tsx`, `purchases/new/page.tsx`, `payments/page.tsx`, `sales/page.tsx`, `products/page.tsx`, and modals, silently hiding records and breaking barcode/SKU quick-add beyond the first page.
3. **Single-Instance Rate Limiting & Local-Only Storage (`High`):** `RateLimiterMemory` (`rateLimiter.ts:6-19`) and local filesystem storage (`STORAGE_DRIVER=s3` fails fast at startup in `env.ts:61-66`) block horizontal multi-replica scaling and stateless container deployments.
4. **Concurrency, Audit & Return Accounting Gaps (`Medium`):** `returnSaleItems()` omits `ORDER BY id` on `FOR UPDATE` (`sales.service.ts:734-736`), has no idempotency protection on `POST /api/v1/sales/:saleId/return`, skips multi-invoice `customerPayments` adjustment on partial cash refunds, `addAttachmentsToPurchase()` checks the 5-file limit outside the transaction (`purchases.service.ts:525-531`), `recordAuditLog` writes outside `tx`, and `server.ts:34` calls `server.closeAllConnections?.()` immediately on shutdown rather than draining active requests.

---

## 2. Project Overview

Hisab Khata manages:
- **Catalog:** Categories, subcategories, brands, piece-based products with auto-generated SKUs, suggested & minimum single/bulk prices, weighted average cost (WAC), and reorder thresholds.
- **Purchasing & Payables:** Multi-item stock-in with optional `otherCostAmount`, binary-sanitized attachments (`sharp` re-encoding), purchase voiding with WAC/price restoration, and FIFO/explicit supplier payments.
- **Dual-Mode POS & Receivables:** Single/Bulk mode switching per invoice or line item, Walk-in & registered customers, credit-limit override RBAC, partial/full invoice returns (`RET-...`), and Baki collection receipts.
- **Security & Governance:** Argon2id password hashing, HS256 JWT + stateful session/token revocation, refresh token reuse detection, double-submit CSRF protection, and RBAC with per-user permission overrides.

---

## 3. Actual Technology Stack

Verified directly from `backend/package.json`, `frontend/package.json`, `backend/tsconfig.json`, `frontend/tsconfig.json`, and `backend/drizzle.config.ts`:

| Layer | Technology |
|---|---|
| Language | TypeScript (`^5.8.3` backend & frontend) |
| Backend Runtime & Framework | Node.js 22 (ESM), Express 5 (`^5.1.0`) |
| Database & ORM | PostgreSQL (PG 18 local, `pg ^8.16.0`), Drizzle ORM (`^0.44.5`), `drizzle-kit` |
| Validation & Precision | `zod` (`^4.0.0` backend), `decimal.js` (`^10.5.0`) |
| Auth & Security | `argon2`, `jsonwebtoken`, `helmet`, `rate-limiter-flexible`, `cookie-parser`, `sharp`, `file-type` |
| Frontend Framework | Next.js `16.4.6` (App Router, Webpack build), React `19.1.0` |
| Frontend Data & UI | `@tanstack/react-query ^5.72.2`, Tailwind CSS `^4.1.6`, `lucide-react`, `recharts`, `sonner` |
| Testing | Backend: `vitest ^3.2.4` + `supertest`; Frontend: `node --experimental-strip-types --test` |
| DevOps / CI | `backend/Dockerfile`, `frontend/Dockerfile` (`node:22-alpine`), `.github/workflows/ci.yml` |

---

## 4. Architecture Overview

- **Backend:** Modular layered monolith (`routes -> validation middleware -> controller -> service -> Drizzle ORM / PostgreSQL`). Business logic and transaction boundaries reside cleanly in `*.service.ts`.
- **Frontend:** Next.js App Router (`(auth)` and `(dashboard)` route groups) backed by TanStack Query, `AuthContext`, centralized `apiRequest()` (`src/services/apiClient.ts`), and domain service wrappers (`src/services/*.service.ts`).
- **Database:** `26` normalized PostgreSQL tables with strict `NUMERIC(14,2)` / `NUMERIC(14,3)` types, `CHECK` constraints on balances and enums, and `8` sequential SQL migrations (`0000`–`0007`).

---

## 5. Backend Audit

**Strengths:**
- Clean separation between routes, Zod validation, controllers, and transactional services.
- Deterministic `ORDER BY id FOR UPDATE` locking in `createDualModeSale`, `voidSale`, `createPurchaseWithStockIn`, and `voidPurchaseReceive`.
- `claimIdempotencyInTx` + `completeIdempotencyInTx` (`idempotency.ts:47-140`) eliminates the prior idempotency TOCTOU race and hashes uploaded file buffers with SHA-256.
- `voidPurchaseReceive()` (`purchases.service.ts:776-867`) accurately reverses `weightedAvgCost` and restores `latestPurchaseCost` and suggested prices from remaining completed lots.

**Weaknesses:**
- `returnSaleItems()` (`sales.service.ts:734-736`) omits `ORDER BY id` on `FOR UPDATE`, lacks idempotency key support (`sales.routes.ts:113-119`), and leaves multi-invoice `customerPayments` untouched on partial cash refund (`sales.service.ts:997-999`).
- `addAttachmentsToPurchase()` (`purchases.service.ts:525-531`) checks the attachment count outside `db.transaction` and hardcodes `5` instead of reading `env.MAX_ATTACHMENTS_PER_PURCHASE`.
- `recordAuditLog` (`audit.service.ts`) always uses the global `db` pool rather than accepting an optional `tx` executor.
- `server.ts:34` calls `server.closeAllConnections?.()` immediately on `SIGINT`/`SIGTERM`, cutting off active requests instead of draining them.

---

## 6. Frontend Audit

**Strengths:**
- Dead code (`UpcomingSliceCard.tsx`, unused `zod`, unused icon re-exports) has been removed.
- `apiClient.ts` supports `AbortSignal`, single-flight `attemptTokenRefresh()`, and rotated `hk_csrf` retry.
- `DatePicker.tsx` and `SearchableSelect.tsx` no longer nest interactive `<span role="button">` elements inside trigger `<button>` elements.
- `next.config.ts` now sets `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and `Content-Security-Policy`.

**Weaknesses:**
- **Regression (`reports/page.tsx:55-75,222`):** Conditional `enabled` flags on `profitQuery` / `businessQuery` conflict with `if (isLoading || !pv || !biz || !totals)`, causing non-`pnl` tabs to hang on filter updates.
- **Data Truncation:** `limit: 50/80/100` on dropdowns and POS product fetches (`pos/page.tsx:71,84,90`, `purchases/new/page.tsx:89-107`, `payments/page.tsx:64,69`, `sales/page.tsx:41`, `products/page.tsx:58,63`, etc.).
- **Missing Search Debouncing:** Typing in search inputs immediately fires HTTP requests per keystroke.
- **Prop Mismatch (`sales/page.tsx:224-228`):** Passes `hint` instead of `sublabel` to `SearchableSelect`.
- **A11y / UI Gaps:** `DataTable.tsx:118-120` places `role="button"` on `<tr>` wrapping action buttons; `AppTopbar.tsx:291-304` still shows a static notification placeholder.

---

## 7. Database Design Audit

- **Structure & Constraints:** `26` tables (`sale_returns` and `sale_return_items` added in `0007_military_thunderbolt.sql`), strong FK rules (`restrict` on ledgered entities, `cascade` on line items), and comprehensive `CHECK` constraints (`chk_sales_balance_eq`, `chk_purchases_balance_eq`, `chk_audit_logs_severity`, `chk_user_perm_overrides_effect`, non-negative stock/prices).
- **Indexes:** Secondary indexes added in `0007` cover `audit_logs(entity_type, entity_id)`, `purchases(created_at, created_by, payment_status)`, `sales(payment_status)`, `stock_movements(product_id, created_at)`, `products(deleted_at)`, `sessions(expires_at)`, `idempotency_keys(expires_at)`, and `categories(parent_id, name)`.
- **Remaining Risk:** No scheduled purge/TTL job exists to prune expired rows from `sessions`, `revoked_access_tokens`, and `idempotency_keys`.

---

## 8. API Audit

- Consistent `/api/v1/*` prefix, `{ success, data, meta }` / `{ success: false, error: { code, message, details, requestId } }` envelope, Zod `.strict()` request validation, and OpenAPI/Swagger registration.
- `POST /api/v1/purchases/:purchaseId/attachments` now enforces `requireIdempotencyHeader`, and `DELETE /api/v1/purchases/:purchaseId/attachments/:attachmentId` is available.
- **Gaps:** `POST /api/v1/sales/:saleId/return` lacks `requireIdempotencyHeader`; `GET /api/v1/reports/business` truncates `billWiseProfitRows` and `purchaseRows` at `200` without pagination metadata.

---

## 9. Security Audit

- **Verified Controls:** Argon2id hashing + constant-time dummy verification on unknown users (`auth.service.ts:75`), 5-attempt lockout, HS256 JWT + `jti` revocation, refresh token family reuse detection, double-submit CSRF, magic-byte + `sharp` image sanitization, private storage outside webroot, Swagger gated behind `authenticateMiddleware` in production (`app.ts:69-71`), and `STORAGE_DRIVER=s3` fail-fast (`env.ts:61-66`).
- **Remaining Gaps:** CSP in `frontend/next.config.ts:34` permits `'unsafe-inline'` for `script-src` and `style-src`; `RateLimiterMemory` is single-instance only.

---

## 10. Performance & Scalability Audit

- **Verified Improvements:** Batched `stockMovements` inserts in `returnSaleItems` and `voidPurchaseReceive`; SQL `SUM` for `totalPurchaseOtherCost`; single-registration POS `keydown` listener (`pos/page.tsx:204-230`).
- **Scalability Bottlenecks:**
  - `RateLimiterMemory` (`rateLimiter.ts:6-19`) and `STORAGE_DRIVER=local` prevent multi-instance horizontal scaling.
  - `getBusinessReports` (`reports.service.ts:554-626`) runs unbounded queries on `productProfitRaw`, `customerDueRows`, `supplierPayableRows`, and `stockValuationRows`, while hard-limiting `billWiseRaw` and `purchaseRows` to `200`.
  - Frontend selectors cap results at `50`–`100` items and do not debounce search inputs.

---

## 11. DevOps & Deployment Audit

- **Added Infrastructure:** `backend/Dockerfile`, `frontend/Dockerfile` (multi-stage `node:22-alpine`, non-root `node` / `nextjs` user checks — note both use `USER node`), and `.github/workflows/ci.yml`.
- **Remaining Gaps:** Neither Dockerfile defines a `HEALTHCHECK`; `ci.yml` does not test `docker build`, does not pass `--max-warnings=0` to ESLint, and passes an unused `JWT_REFRESH_SECRET` variable (`ci.yml:30`).

---

## 12. Testing & QA Audit

- **Backend:** 8 test files, 14 tests passing (`vitest run`), including new `audit-remediation.test.ts` covering purchase void WAC reversal, `minSinglePrice` enforcement, and `STAFF` full-return `403` RBAC.
- **Frontend:** 1 test file (`tests/utils.test.ts`), 3 unit tests passing (`node --experimental-strip-types --test`).
- **Gaps:** No backend tests cover `rateLimiter.ts` (`globalRateLimitMiddleware` / `loginRateLimitMiddleware`). Frontend has zero React component, API client, or browser E2E tests, and `frontend/tsconfig.json:41` excludes `tests/`.

---

## 13. Cross-Layer Integration Audit

- Financial, stock, and enum contracts between Drizzle schemas, backend DTOs, and frontend TypeScript types are aligned across POS, Purchases, Payments, and Customers.
- **Confirmed Cross-Layer Defects:**
  1. `frontend/src/app/(dashboard)/reports/page.tsx:55-75,222` breaks non-`pnl` tabs when filters change because UI rendering requires both `pv` and `biz` while only one query is enabled.
  2. `frontend/src/app/(dashboard)/sales/page.tsx:224-228` passes `hint` instead of `sublabel` to `SearchableSelect`.

---

## 14. Code Quality & Folder Structure Assessment

- **Folder Structure:** Appropriate, clean, and well-organized (`backend/src/modules/*`, `backend/src/db/schema/*`, `frontend/src/app/(dashboard)/*`, `frontend/src/components/shared/*`, `frontend/src/services/*`). No restructuring is needed.
- **Code Quality:** Strong TypeScript strictness (`strict: true`, `noUncheckedIndexedAccess: true` on frontend). Backend `npm run lint` emits 4 `no-console` warnings in `backend/src/config/env.ts`; frontend `npm run test` emits `MODULE_TYPELESS_PACKAGE_JSON` warning due to missing `"type": "module"` in `frontend/package.json`.

---

## 15. Detailed Remaining Findings

**Finding ID:** REAUDIT-001  
**Title:** Reports Page Hangs on Filter Change for Non-P&L Tabs  
**Severity:** High  
**Category:** Frontend / Cross-Layer  
**Location:** `frontend/src/app/(dashboard)/reports/page.tsx:55-75, 222`  
**Evidence:** `profitQuery` has `enabled: canViewProfit && (activeTab === "pnl" || activeTab === "variance")` and `businessQuery` has `enabled: canViewProfit && activeTab !== "variance"`, but line 222 checks `isLoading || !pv || !biz || !totals`.  
**Technical Explanation:** Switching date/mode filters updates the `queryKey`, causing the disabled query's `.data` to become `undefined` for the new key.  
**Potential Impact:** Users filtering `bill_pnl`, `sales`, `purchases`, `customer_baki`, `supplier_payables`, `stock`, or `variance` tabs get stuck on `"Loading report data..."`.  
**Recommended Solution:** Gate rendering per `activeTab` (require `pv` for `variance`, `biz && totals` for business-report tabs, and both for `pnl`).  
**Verification Status:** Confirmed  
**Remediation Priority:** Immediate

---

**Finding ID:** REAUDIT-002  
**Title:** Hardcoded `limit: 50/80/100` Truncates POS Catalog and Entity Selectors  
**Severity:** High  
**Category:** Frontend / Scalability  
**Location:** `frontend/src/app/(dashboard)/pos/page.tsx:71,84,90,183-194`; `purchases/new/page.tsx:89-107`; `payments/page.tsx:64,69`; `sales/page.tsx:41`; `products/page.tsx:58,63`  
**Evidence:** All selector queries fetch a single fixed page (`limit: 50`, `80`, or `100`), and `handleScanSubmit` only searches the in-memory `products` slice.  
**Technical Explanation:** Catalogs or customer/supplier lists exceeding 80–100 records are silently truncated.  
**Potential Impact:** Missing products/customers/suppliers in POS, stock-in, and payment workflows.  
**Recommended Solution:** Implement server-backed async search in `SearchableSelect` and direct SKU/barcode lookup API call in `handleScanSubmit`.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** REAUDIT-003  
**Title:** Local-Only File Storage Blocks Multi-Replica Deployments  
**Severity:** High  
**Category:** Backend / Scalability / DevOps  
**Location:** `backend/src/config/env.ts:61-66`, `backend/src/infrastructure/storage/localStorage.provider.ts`  
**Evidence:** `STORAGE_DRIVER=s3` exits the process on startup; only local disk storage is implemented.  
**Technical Explanation:** Containerized or horizontally scaled instances without shared RWX storage cannot share or persist uploaded purchase attachments across restarts/replicas.  
**Potential Impact:** Broken attachment downloads or lost files in multi-instance production environments.  
**Recommended Solution:** Implement an S3-compatible `StorageProvider` when scaling beyond a single stateful node.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** REAUDIT-004  
**Title:** Process-Local `RateLimiterMemory` Does Not Scale Horizontally  
**Severity:** High  
**Category:** Security / Scalability  
**Location:** `backend/src/middleware/rateLimiter.ts:6-19`  
**Evidence:** `globalLimiter`, `authIpLimiter`, and `authAccountLimiter` use `RateLimiterMemory`.  
**Technical Explanation:** Rate-limit counters live in Node.js heap memory per process and reset on restart.  
**Potential Impact:** Multi-instance deployments multiply effective brute-force allowance by replica count.  
**Recommended Solution:** Support Redis-backed `RateLimiterRedis` when `REDIS_URL` is configured.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** REAUDIT-005  
**Title:** Missing `ORDER BY id` on `FOR UPDATE` in `returnSaleItems`  
**Severity:** Medium  
**Category:** Backend / Database Concurrency  
**Location:** `backend/src/modules/sales/sales.service.ts:734-736`  
**Evidence:** `tx.execute(sql\`SELECT id, current_stock FROM products WHERE id IN (...) FOR UPDATE\`)` has no `ORDER BY id`.  
**Technical Explanation:** Unlike `createDualModeSale` (`line 260`) and `voidSale` (`line 601`), lock acquisition order is non-deterministic.  
**Potential Impact:** Potential PostgreSQL deadlocks under concurrent multi-item returns and sales.  
**Recommended Solution:** Add `ORDER BY id` to the `FOR UPDATE` query.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** REAUDIT-006  
**Title:** Partial Sales Returns Lack Idempotency Protection and Multi-Invoice Receipt Sync  
**Severity:** Medium  
**Category:** Backend / Accounting  
**Location:** `backend/src/modules/sales/sales.routes.ts:113-119`, `backend/src/modules/sales/sales.service.ts:671, 997-999`  
**Evidence:** `POST /:saleId/return` does not use `requireIdempotencyHeader` or `claimIdempotencyInTx`; partial refunds skip `customerPayments` when multiple allocations exist (`sales.service.ts:997-999`).  
**Technical Explanation:** Network retries on partial returns can double-return items; multi-invoice receipts can drift from `sales.paidAmount`.  
**Potential Impact:** Duplicate stock/refund mutations on retry; receipt ledger mismatch on multi-invoice Baki settlements.  
**Recommended Solution:** Add `requireIdempotencyHeader` + `claimIdempotencyInTx` on `returnSaleItems` and record explicit refund/adjustment entries for multi-invoice allocations.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** REAUDIT-007  
**Title:** Concurrent Attachment Upload Limit Check Outside Transaction  
**Severity:** Medium  
**Category:** Backend / Concurrency  
**Location:** `backend/src/modules/purchases/purchases.service.ts:506, 525-531`  
**Evidence:** `MAX_ATTACHMENTS_PER_PURCHASE = 5` is hardcoded (ignoring `env.MAX_ATTACHMENTS_PER_PURCHASE`) and checked via `db.select` before `db.transaction` without locking the `purchases` row.  
**Technical Explanation:** Concurrent `POST /:purchaseId/attachments` calls with distinct idempotency keys can both pass the `< 5` check.  
**Potential Impact:** Attachment count can exceed the configured cap.  
**Recommended Solution:** Lock the `purchases` row `FOR UPDATE` and validate count against `env.MAX_ATTACHMENTS_PER_PURCHASE` inside `db.transaction`.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** REAUDIT-008  
**Title:** `recordAuditLog` Executes Outside Transaction Boundary  
**Severity:** Medium  
**Category:** Backend / Reliability  
**Location:** `backend/src/modules/audit-logs/audit.service.ts:20-38`, `backend/src/modules/purchases/purchases.service.ts:594, 660`  
**Evidence:** `recordAuditLog` always writes to the global `db` pool and accepts no `tx` parameter.  
**Technical Explanation:** Calling `recordAuditLog` inside `db.transaction` persists the audit row even if the transaction later rolls back.  
**Potential Impact:** False audit records on rolled-back transactions.  
**Recommended Solution:** Accept an optional `tx` executor in `recordAuditLog` (or call only after transaction commit).  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** REAUDIT-009  
**Title:** Abrupt `server.closeAllConnections()` During Graceful Shutdown  
**Severity:** Medium  
**Category:** Backend / DevOps  
**Location:** `backend/src/server.ts:26-34`  
**Evidence:** `server.closeAllConnections?.()` is invoked immediately after `server.close(...)`.  
**Technical Explanation:** In Node HTTP servers, `closeAllConnections()` terminates active in-flight sockets immediately rather than only idle keep-alive sockets (`closeIdleConnections()`).  
**Potential Impact:** In-flight checkout or payment requests can be dropped during rolling deploys.  
**Recommended Solution:** Replace `server.closeAllConnections?.()` with `server.closeIdleConnections?.()` and keep `closeAllConnections?.()` only inside the 10s forced-shutdown timeout.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** REAUDIT-010  
**Title:** Unpaginated / 200-Row-Truncated Business Reports & Missing Search Debouncing  
**Severity:** Medium  
**Category:** Backend & Frontend / Performance  
**Location:** `backend/src/modules/reports/reports.service.ts:554-626`; `frontend/src/app/(dashboard)/pos/page.tsx:47`, `products/page.tsx:36`, `payments/page.tsx:35`, `sales/page.tsx:30`  
**Evidence:** `getBusinessReports` hard-limits `billWiseRaw` and `purchaseRows` at `.limit(200)` while leaving 4 other queries unbounded; frontend search inputs fire queries on every keystroke.  
**Technical Explanation:** Large datasets either truncate silently or return oversized payloads, while un-debounced inputs amplify API load.  
**Potential Impact:** Incomplete report registers and excessive database queries under active typing.  
**Recommended Solution:** Paginate report register endpoints and add a `250ms`–`300ms` debounce hook on search inputs.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** REAUDIT-011  
**Title:** Broken `hint` Prop on `sales/page.tsx` Customer `SearchableSelect` & CSP `'unsafe-inline'`  
**Severity:** Medium  
**Category:** Frontend / Security  
**Location:** `frontend/src/app/(dashboard)/sales/page.tsx:224-228`, `frontend/next.config.ts:34`  
**Evidence:** `sales/page.tsx` passes `hint` instead of `sublabel` (ignored by `SearchableSelect`); `next.config.ts` sets `script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'`.  
**Technical Explanation:** Customer phone/type metadata is dropped from the dropdown; `'unsafe-inline'` weakens XSS defense-in-depth.  
**Potential Impact:** Reduced UX clarity on customer filter and weaker CSP script enforcement.  
**Recommended Solution:** Rename `hint` to `sublabel` in `sales/page.tsx`, and adopt nonce-based CSP for scripts when feasible.  
**Verification Status:** Confirmed  
**Remediation Priority:** Short-Term

---

**Finding ID:** REAUDIT-012  
**Title:** Missing Frontend Component/E2E Tests, Rate-Limiter Tests & Expiring-Table Purge  
**Severity:** Medium / Low  
**Category:** QA / Database Maintenance  
**Location:** `frontend/tests/utils.test.ts`, `frontend/tsconfig.json:41`, `backend/tests/`, `backend/src/db/schema/users.ts`, `idempotency.ts`  
**Evidence:** Frontend only tests 3 utility functions (`tests/` excluded from `tsc`); backend has no test exercising `429` rate limits; `sessions`, `revoked_access_tokens`, and `idempotency_keys` have no scheduled cleanup job.  
**Potential Impact:** UI/auth regressions, unverified rate-limit behavior, and long-term table bloat.  
**Recommended Solution:** Add React Testing Library / Playwright E2E coverage, a rate-limiter integration test, and a periodic cleanup job for expired token/idempotency rows.  
**Verification Status:** Confirmed  
**Remediation Priority:** Medium-Term

---

**Finding ID:** REAUDIT-013  
**Title:** Minor Code Quality, A11y & DevOps Polish Items  
**Severity:** Low  
**Category:** Code Quality / A11y / DevOps  
**Location:** `backend/src/config/env.ts:45,52,57,62`, `frontend/package.json`, `frontend/src/components/shared/DataTable.tsx:118-120`, `AppTopbar.tsx:291-304`, `backend/Dockerfile`, `frontend/Dockerfile`, `.github/workflows/ci.yml:30,45`  
**Evidence:** 4 ESLint `no-console` warnings in `env.ts`; missing `"type": "module"` in `frontend/package.json` causes Node ESM reparsing warning; `DataTable` `role="button"` on `<tr>` wraps action buttons; `AppTopbar` notifications bell is static; Dockerfiles lack `HEALTHCHECK`; `ci.yml` sets unused `JWT_REFRESH_SECRET` and omits `--max-warnings=0`.  
**Recommended Solution:** Clean up warnings, add `HEALTHCHECK` to Dockerfiles, remove `JWT_REFRESH_SECRET` from `ci.yml`, and move clickable row triggers to primary cell links/buttons.  
**Verification Status:** Confirmed  
**Remediation Priority:** Long-Term

---

## 16. Verification Commands and Results

Executed on **2026-12-02**:
- `cd backend && npm run typecheck && npm run lint && npm run build && npm test`:
  - `tsc --noEmit`: **PASS** (exit `0`)
  - `eslint src tests`: **PASS** (0 errors, 4 warnings in `src/config/env.ts`)
  - `tsc -p tsconfig.json`: **PASS** (exit `0`)
  - `vitest run`: **PASS** — **8 test files passed (8/8), 14 tests passed (14/14)**
- `cd frontend && npm test && npm run typecheck && npm run lint && npm run build`:
  - `node --experimental-strip-types --test tests/*.test.ts`: **PASS** — **3 tests passed (3/3)** (with `MODULE_TYPELESS_PACKAGE_JSON` warning)
  - `tsc --noEmit`: **PASS** (exit `0`)
  - `eslint src`: **PASS** (0 errors, 0 warnings)
  - `next build --webpack`: **PASS** (18 static/route entries compiled)

---

## 17. Areas Not Verified and Limitations

- Live browser visual/responsive rendering (mobile/tablet/desktop viewports) was not executed during this read-only re-audit pass.
- `docker build` and GitHub Actions workflow execution were not run locally (no Docker daemon test executed).
- `npm audit` against the remote npm registry was not run due to offline/sandboxed environment constraints.

---

## 18. Final Technical Verdict

| Area | Evaluation | Notes |
|---|---|---|
| Backend Architecture | **PASS WITH OBSERVATIONS** | Clean modular boundaries; `recordAuditLog` lacks `tx` parameter. |
| Backend Code Quality | **PASS WITH OBSERVATIONS** | Strong TS strictness; 4 `no-console` lint warnings in `env.ts`. |
| Frontend Architecture | **PASS WITH OBSERVATIONS** | Clean App Router + React Query structure; needs search debouncing & server-backed selectors. |
| Frontend Code Quality | **NEEDS IMPROVEMENT** | `reports/page.tsx` filter-change hang (`REAUDIT-001`) and `sales/page.tsx` `hint` prop bug (`REAUDIT-011`). |
| UI/UX Implementation | **NOT VERIFIED** | Code-level a11y verified; live browser viewport rendering not executed in this pass. |
| Database Design | **PASS** | 26 normalized tables, `CHECK` constraints, `sale_returns` schema, and `0007` indexes verified. |
| Database Performance | **PASS WITH OBSERVATIONS** | Key indexes present; `returnSaleItems` missing `ORDER BY id` on `FOR UPDATE`; `getBusinessReports` has 200-row cap / unbounded queries. |
| API Architecture | **PASS WITH OBSERVATIONS** | Consistent envelope/validation; `sales/:saleId/return` lacks idempotency. |
| Application Security | **PASS WITH OBSERVATIONS** | Strong auth/CSRF/upload controls; `RateLimiterMemory` is single-node; CSP uses `'unsafe-inline'`. |
| Performance | **NEEDS IMPROVEMENT** | Un-debounced search inputs and truncated selectors (`50`–`100` limit). |
| Scalability | **NEEDS IMPROVEMENT** | Local-only file storage and in-memory rate limiting block horizontal scaling. |
| DevOps & Deployment | **PASS WITH OBSERVATIONS** | Dockerfiles & CI added; missing `HEALTHCHECK`, `closeIdleConnections()`, and `--max-warnings=0`. |
| Testing & QA | **NEEDS IMPROVEMENT** | Backend integration suite is solid (14/14), but rate limiting is untested and frontend lacks component/E2E tests. |
| Documentation | **PASS WITH OBSERVATIONS** | Swagger & audit docs present; operational runbooks/DR not separately documented. |
| Cross-Layer Integration | **NEEDS IMPROVEMENT** | `reports/page.tsx` disabled-query gating bug (`REAUDIT-001`) and `sales/page.tsx` `hint` mismatch (`REAUDIT-011`). |
| Overall Maintainability | **PASS WITH OBSERVATIONS** | Well-structured TypeScript codebase with low structural debt. |
| Production Readiness | **NEEDS IMPROVEMENT** | Fix `REAUDIT-001` (Reports tab hang), `REAUDIT-005`/`006` (return locking/idempotency), and `REAUDIT-009` (graceful shutdown) before single-node launch; address `REAUDIT-002`/`003`/`004` before scaling. |
