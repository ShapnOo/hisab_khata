# Hisab Khata — Architecture, Folder Structure & Verification Audit

**Audit Date:** 2026-12-01  
**Status:** Verified & Passing (Backend Typecheck/Lint/Build, 7/7 Test Suites / 13/13 Tests, Frontend Typecheck/Lint/Build across 18/18 Routes)

---

## 1. Backend Architecture & Folder Structure (`backend/src`)

The backend follows a **modular layered architecture** (Express 5 + TypeScript + PostgreSQL + Drizzle ORM + Zod):

```text
backend/src/
├── config/                 # Environment validation (Zod), PostgreSQL pool, Pino logger, OpenAPI registry
├── common/
│   ├── constants/          # Cookie names, RBAC permission keys & role codes
│   ├── errors/             # Typed AppError hierarchy (400, 401, 403, 404, 409, 422, 429)
│   ├── http/               # Uniform API response envelopes & asyncHandler
│   ├── types/              # Express Request augmentation (req.auth, req.requestId)
│   └── utils/              # Argon2id/JWT/HMAC crypto, decimal.js helpers, pagination, doc numbers
├── db/
│   ├── schema/             # 12 Drizzle schema files (24 PostgreSQL tables + CHECK constraints + indexes)
│   ├── migrations/         # Versioned SQL migrations (0000 through 0006)
│   └── seeds/              # Core RBAC/Owner seed + idempotent realistic business demo seed
├── infrastructure/
│   ├── media/              # Sharp image re-encoding & magic-byte validation
│   └── storage/            # Local disk attachment storage with path-traversal protection
├── middleware/             # Security & cross-cutting pipeline:
│   ├── requestId.ts        # Correlation ID per request
│   ├── securityHeaders.ts  # Helmet CSP & HSTS headers
│   ├── rateLimiter.ts      # Global (200/min) + login IP/account rate limiting
│   ├── csrfGuard.ts        # Double-submit x-csrf-token + Origin allowlist
│   ├── authenticate.ts     # Bearer JWT / HttpOnly cookie + revoked token & session checks
│   ├── authorize.ts        # Granular RBAC permission enforcement
│   ├── idempotency.ts      # Idempotency-Key enforcement for financial mutations
│   ├── uploadMiddleware.ts # Multer memory buffer upload guard
│   ├── validateRequest.ts  # Strict Zod validation for body, params, and query
│   └── errorHandler.ts     # Centralized error serialization without stack-trace leaks
└── modules/                # 16 vertical feature modules (*.routes.ts, *.controller.ts, *.service.ts, *.schema.ts)
    ├── auth/
    ├── users/
    ├── roles/
    ├── brands/
    ├── categories/
    ├── products/
    ├── suppliers/
    ├── purchases/
    ├── supplier-payments/
    ├── customers/
    ├── customer-payments/
    ├── sales/
    ├── stock-movements/
    ├── reports/
    ├── audit-logs/
    └── health/
```

### Key Architectural Strengths
- **Concurrency & Financial Precision:** Uses `DECIMAL(12,2)` / `DECIMAL(14,2)` for money, `DECIMAL(12,3)` for quantities, database `CHECK` constraints (`paid + due = total`), and `SELECT ... FOR UPDATE` row locking in deterministic UUID order inside database transactions.
- **Cost Confidentiality:** `STAFF` accounts cannot access purchase/weighted-average cost fields (`inventory:view_cost`) or profit/margin analytics (`reports:view_profit`).
- **Auditability:** All security events, role changes, stock-ins, sales, returns, voids, and payments are logged to `audit_logs` and `stock_movements`.

---

## 2. Frontend Architecture & Folder Structure (`frontend/src`)

The frontend uses **Next.js 16 (App Router) + React 19 + Tailwind CSS + TanStack Query**:

```text
frontend/src/
├── app/
│   ├── globals.css             # Theme tokens, A4 @media print rules, spinner-free number inputs
│   ├── icon.png                # App favicon
│   ├── login/                  # Authentication screen
│   └── (dashboard)/            # Authenticated shell with auto-collapsing POS sidebar
│       ├── page.tsx            # Live operational dashboard KPIs, low-stock alerts, recent sales
│       ├── pos/                # 7/5 split POS screen (Single/Wholesale, editable unit price, Return modal)
│       ├── sales/              # Sales register + printable/PDF invoice + partial/full return + void
│       ├── products/           # Product catalog (optional Brand/Cat/Subcat, immutable SKU & Barcode, stock ledger)
│       ├── categories/         # 3-tab table view (Categories, Subcategories, Brands)
│       ├── purchases/          # Stock-In receive history & multi-item receive form (+ Other Costing & attachments)
│       ├── suppliers/          # Supplier directory & payable ledger
│       ├── customers/          # Customer directory, credit limits & Baki ledger
│       ├── payments/           # Supplier payment vouchers (multi-receive) & Customer Baki receipts
│       ├── reports/            # Minimal table-based P&L, Bill-Wise P&L, Sales, Purchases, Baki & Stock reports + Print/PDF
│       ├── profile/            # Profile hero, grouped searchable permissions & password rotation
│       └── admin/              # User accounts, custom role creation, permission matrix & audit logs
├── components/
│   ├── auth/                   # Auth & route guards
│   ├── layout/                 # AppSidebar (auto-collapses on /pos), AppTopbar, navigation config
│   ├── providers/              # QueryClient & Auth/Theme providers
│   ├── shared/                 # BrandLogo, DataTable, DatePicker, KpiStatGrid, NativeModal, PageHeader, SearchableSelect
│   └── ui/                     # Base UI primitives (Badge, Button, Card, FormField, ConfirmDialog)
├── features/                   # Domain modals & composite sub-components:
│   ├── admin/                  # RolePermissionsMatrix, UserModals, permissionLabels
│   ├── customers/              # CustomerModals
│   ├── products/               # CategoryModals, ProductModals
│   ├── purchases/              # PurchaseParts
│   ├── sales/                  # PosParts, SaleInvoiceModal, SaleReturnModal
│   └── suppliers/              # SupplierModals
├── hooks/                      # useAuth & theme hooks
├── lib/                        # Currency, date formatting & class-name utilities
├── services/                   # Typed API client & modular service wrappers
└── types/                      # Shared TypeScript API contracts
```

---

## 3. Verified Quality & Build Checks

- **Backend Typecheck, Lint & Build:** `npm run typecheck && npm run lint && npm run build` — **0 errors**.
- **Backend Automated Tests (`npm test`):** **7/7 test files (13/13 tests)** passing, covering security/RBAC, catalog/cost-hiding, stock-in/attachments/vouchers, customers/Baki, dual-mode POS/returns/reports, and full end-to-end lifecycle (`e2e-full-lifecycle.test.ts`).
- **Frontend Typecheck, Lint & Build:** `npm run typecheck && npm run lint && npm run build` — **0 errors** across all **18/18** App Router routes.
