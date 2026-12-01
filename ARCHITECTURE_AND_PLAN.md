# Hisab Khata — Full-Stack Architecture, UI Design System & Security Plan

> **Status:** Architecture & Specification Blueprint (Pre-Implementation)  
> **Stack:** Next.js 15+ (App Router, TypeScript) · Express.js (TypeScript) · OpenAPI 3.1 / Swagger · PostgreSQL 16+ · Private Object/File Storage  
> **UI System:** Adapted from **CriptonHRIS** Design System (`Inter`, `14px` root scale, OKLCH Deep Blue & Slate light/midnight dark theme, `w-64` sticky sidebar, `h-14` glass topbar with `⌘K` search).

---

## 1. Executive Summary & Business Rules

**Hisab Khata** is a multi-user inventory, procurement, dual-mode sales, and customer/supplier **Baki (Due) Ledger** platform engineered with financial-grade ACID integrity and defense-in-depth security:

1. **Multi-User & Multi-Account RBAC (`OWNER`, `MANAGER`, `STAFF`, Per-User Overrides):**
   - Multi-account system with distinct user logins, role-based access control, granular menu/action permissions, per-user overrides, and full staff attribution on every sale, purchase, Baki payment, and price override.
2. **Piece-Based Inventory (No Carton Multiplier Complexity):**
   - Every product is stocked and sold cleanly in **individual units (`pc` / base unit such as `pcs`, `kg`, `ltr`)** — zero carton conversion math.
   - Each product defines two suggested selling rates: **Suggested Single Price (`suggested_single_price`)** and **Suggested Bulk Price (`suggested_bulk_price`)**, plus optional minimum floor thresholds (`min_single_price`, `min_bulk_price`).
3. **Procurement / Stock-In ("Maal Ana"):**
   - Select or quick-create a **Supplier**, enter purchased products, quantities (`pc`), purchase unit cost, payment status (**Paid / Partial / Due**), and attach **multiple proof documents** (supplier memos, challans, PDF bills, images).
   - Submitting atomically adds stock (`PURCHASE_IN`), recalculates weighted average cost, and updates supplier payable if bought on credit.
4. **Customer Management & Dual-Mode Sales (Single vs. Bulk + Manual Price + Baki):**
   - Create and manage **Customers** (or quick-add inline during billing) with credit limit and running due (**Baki**) ledger.
   - At sale time, explicitly select **Sale Mode (`SINGLE` or `BULK`)** (invoice-level with optional per-line override).
   - The POS displays live stock and the **mode-appropriate suggested price** (plus optional last price sold to that customer), while letting the user **manually type the final selling price by hand (`unit_price`)**.
   - Supports **Full Paid, Partial Payment, and Full Baki (Due)** sales, plus standalone **Baki Collection** and **Supplier Payment** vouchers.

---

## 2. UI / UX Design System (Aligned with `criptonhris`)

Analyzed directly from `/Volumes/Office Files/1. Projects/criptonhris` (`src/styles.css`, `src/routes/__root.tsx`, `BaseSidebar.tsx`, `Topbar.tsx`, `StatCards.tsx`, `login.tsx`, `user-management.tsx`) so **Hisab Khata** carries the same crisp enterprise look, typography, spacing, sidebar, and topbar ergonomics—built on Next.js App Router with real backend security.

### 2.1 Typography & Spacing Tokens

| Token / Element | Exact Specification |
| :--- | :--- |
| **Font Family** | `"Inter", ui-sans-serif, system-ui, sans-serif` (weights `400, 500, 600, 700, 800`) for `--font-sans`, `--font-display`, and `--font-mono` |
| **OpenType & Rendering** | `font-feature-settings: "cv02", "cv03", "cv04", "cv11"`, `-webkit-font-smoothing: antialiased` |
| **Root Font Size** | `html { font-size: 14px; }` |
| **Headings** | `h1..h5` use `--font-display`, `letter-spacing: -0.015em` |
| **Border Radius** | `--radius: 0.75rem` (`12px` base); buttons standardized to `0.55rem` |
| **Micro-Scale Hierarchy** | Topbar title: `text-sm font-bold` (`14px`) + subtitle `text-[11px]`; Sidebar brand: `text-[13px] font-extrabold`, badge `text-[9px] uppercase tracking-[0.2em]`; Sidebar section headers: `text-[9px] font-extrabold uppercase tracking-widest`; Nav items: `text-[12px] font-semibold` (parent) / `text-[11px] font-medium` (sub-item); KPI labels: `text-[9px] font-bold uppercase tracking-wider`; KPI values: `text-xl font-extrabold leading-none`; Badges/pills: `text-[8.5px]`–`text-[10px] font-bold`; Tables: `text-sm` with `h-10 px-2` headers & `p-2` compact cells |

### 2.2 Color Palette (OKLCH Deep Blue & Slate — Light + Midnight Dark)

| CSS Variable | Light Mode (`:root`) | Midnight Dark Mode (`.dark`) | Usage |
| :--- | :--- | :--- | :--- |
| `--background` | `oklch(0.965 0.01 250)` | `oklch(0.11 0.02 255)` | App canvas background |
| `--foreground` | `oklch(0.18 0.03 250)` | `oklch(0.96 0.008 250)` | Primary text |
| `--card` / `--popover` | `oklch(1 0 0)` | `oklch(0.18 0.025 255)` | Elevated cards, modals, popovers |
| `--primary` | `oklch(0.48 0.19 255)` | `oklch(0.65 0.17 250)` | Primary actions, active nav, brand accent |
| `--primary-glow` | `oklch(0.62 0.17 250)` | `oklch(0.72 0.15 245)` | Brand gradient & hover glow |
| `--success` | `oklch(0.62 0.16 155)` | `oklch(0.7 0.16 155)` | Paid status, healthy margin, stock-in |
| `--warning` | `oklch(0.75 0.16 75)` | `oklch(0.8 0.16 75)` | Partial Baki, low stock, below-suggested price |
| `--destructive` | `oklch(0.58 0.21 25)` | `oklch(0.65 0.2 25)` | Overdue Baki, below-cost alert, void/logout |
| `--info` | `oklch(0.58 0.16 250)` | `oklch(0.7 0.16 250)` | Bulk mode badges, informational metrics |
| `--sidebar` | `oklch(1 0 0)` | `oklch(0.14 0.02 255)` | Sticky left sidebar surface |
| `--sidebar-border` | `oklch(0.935 0.005 250)` | `oklch(1 0 0 / 6%)` | Sidebar divider lines |
| `--border` | `oklch(0.92 0.008 250)` | `oklch(1 0 0 / 8%)` | Card & table hairline borders |

### 2.3 Application Shell, Sidebar & Topbar Design

```text
+------------------------------------------------------------------------------------+
| SIDEBAR (w-64, sticky h-screen, bg-sidebar, border-r) | TOPBAR (h-14, sticky, blur)|
|-------------------------------------------------------|----------------------------|
| [HK] Hisab Khata               [RETAIL • WHOLESALE]   | Greeting, <User> + Role    |
| (3D perspective-flip badge, px-5 py-4)                | [Search... ⌘K] [☀/🌙][🔔][👤]|
|-------------------------------------------------------|----------------------------|
| SECTION: OPERATIONS (9px uppercase)                   | MAIN CONTENT CANVAS        |
| • Dashboard Overview            [active glowing dot]  | (p-3.5 md:p-4.5 lg:p-5)    |
| • Quick POS Sale (Single/Bulk)                        | • 6-col Tinted KPI Cards   |
| ▾ Inventory & Procurement                             |   with mini Sparklines     |
|     • Product Catalog (Single/Bulk Rates)             | • Charts (Single vs Bulk,  |
|     • Stock-In / Purchases (Attachments)              |   Cash vs Baki Collection) |
|     • Suppliers & Payables                            | • Dense Operational Tables |
|     • Stock Movement Ledger                           |   & Fast Keyboard POS      |
| ▾ Hisab Khata & Customers                             |                            |
|     • Customers & Credit Limits                       |                            |
|     • Baki / Due Collection                           |                            |
|     • Supplier Payments                               |                            |
| ▾ Reports & Governance (Role-Gated)                   |                            |
|     • Profit & Single/Bulk Analytics                  |                            |
|     • Manual Price Variance Report                    |                            |
|     • User Management & RBAC Matrix                   |                            |
|     • Security Audit Logs                             |                            |
|-------------------------------------------------------|----------------------------|
| Footer: [Settings]  [Support]  [Sign Out ->]          |                            |
+------------------------------------------------------------------------------------+
```

- **Sidebar (`AppSidebar`):** Sticky `w-64` desktop rail (`lg:flex`) + responsive mobile drawer, `size-8.5` 3D flip brand badge (`from-primary to-primary-glow`), collapsible submenu groups (`bg-sidebar-accent/25 rounded-xl`), active indicator glowing dot (`animate-pulse`), `sessionStorage` scroll & menu persistence, and role-aware item filtering.
- **Topbar (`AppTopbar`):** Sticky `h-14` (`bg-card/90 backdrop-blur-md border-b border-border/60`), dynamic greeting (`text-sm font-bold`) + subtitle (`text-[11px]`), expanding pill `⌘K` Command Search (`w-76 focus:w-88 h-9.5`) searching Menus/Products/Customers/Suppliers, Light/Dark toggle, Notification Bell (Low Stock, Overdue Baki, Price Override alerts), and Profile menu (`w-56 rounded-xl`).
- **KPI Stat Cards (`KpiCardGrid`):** 6-column responsive grid (`primary`, `success`, `warning`, `info`, `violet`, `rose` tints) with `Recharts` `AreaChart` sparklines.
- **Login Screen:** `AuroraCanvas` ambient ribbon backdrop with Light/Dark toggle, backed by real PostgreSQL Argon2id + HttpOnly Cookie auth.

### 2.4 Strictly Enforced Reusable Component & Modular Page Mandate

- **Single Shared UI Primitives (`src/components/ui/` & `src/components/shared/`):** Every page must consume the shared `Button`, `Badge`, `Card`, `Input`, `Select`, `Textarea`, `FieldWrapper`, `PageHeader`, `DataTable`, `SearchableSelect`, `DatePicker`, `NativeModal`, and `ConfirmDialog` components — **no inline duplicate buttons, tables, dropdowns, or calendars**.
- **Feature Decomposition (`src/features/<domain>/`):** Modals, form drawers, and complex sub-views live inside `src/features/<domain>/` so every `page.tsx` stays concise, readable, and consistently under ~200 lines.

---

## 3. System Architecture

```mermaid
flowchart LR
    User["Browser / Multi-User POS Clients"] -->|"HTTPS TLS 1.3"| Proxy["Reverse Proxy (Nginx / Caddy)"]
    Proxy -->|"/ (Next.js App Router UI)"| Next["Next.js 15+ Frontend"]
    Proxy -->|"/api/v1/* (REST API)"| Express["Express.js API Gateway"]
    Proxy -->|"/api-docs (Dev / Owner Gated)"| Swagger["Swagger UI (OpenAPI 3.1)"]

    subgraph APILayer["Express.js Modular Monolith"]
        SecMW["Security Pipeline (Helmet, CORS, Rate Limit, CSRF, Auth, RBAC)"]
        ZodVal["Zod Validation (.strict) & OpenAPI Registry"]
        Services["Domain Services (ACID Tx, FOR UPDATE Locks, Decimal Math)"]
        FileSanitizer["Attachment Pipeline (Magic Bytes + Sharp EXIF Strip)"]
        Swagger --- ZodVal
        SecMW --> ZodVal --> Services
        Services --> FileSanitizer
    end

    Express --> APILayer
    Services -->|"Parameterized SQL + Row Locks"| Postgres[("PostgreSQL 16+")]
    FileSanitizer -->|"UUID Keys (Private)"| Storage[("Private Storage / S3 / MinIO")]
    Services -->|"Redacted JSON Logs + Audit Events"| Logs["Pino Logs & Audit Trail"]
```

### Technology Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Project Layout** | Clean two-folder separation (`backend/` & `frontend/`) | Independent, crystal-clear separation between Express API and Next.js App Router UI. |
| **Frontend** | Next.js 15+ (App Router), TypeScript (`strict`), Tailwind CSS v4, shadcn/ui (New York), Recharts, TanStack Query, React Hook Form | Matches CriptonHRIS UI patterns cleanly while adding SSR route protection and fast POS interactions. |
| **Backend** | Node.js 22 LTS, Express.js, TypeScript (`strict`) | Layered modular monolith (`routes -> controller -> service -> repository`). |
| **API Docs** | `@asteasolutions/zod-to-openapi` + `swagger-ui-express` | Zod schemas act as Single Source of Truth for runtime validation & OpenAPI 3.1 Swagger docs. |
| **Database** | PostgreSQL 16+ + **Drizzle ORM** (`node-postgres` pool) | Native SQL control for `SELECT ... FOR UPDATE` locks, `NUMERIC(14,2)`, `CHECK` constraints, and ACID transactions. |
| **Exact Arithmetic** | `decimal.js` + PostgreSQL `NUMERIC` | Exact currency and quantity precision with zero floating-point drift. |
| **Security** | `argon2`, `jose`, `helmet`, `rate-limiter-flexible`, `file-type`, `sharp`, `pino` | Defense-in-depth across auth, RBAC, uploads, API inputs, and logging. |

---

## 4. Complete Feature List

### 4.1 Multi-User Accounts, Roles & Permissions (RBAC)
- **`OWNER`:** Full system access — user/role management, view purchase costs & real profit margins, view below-cost/price-variance alerts, override credit limits, void invoices, access security audit logs.
- **`MANAGER`:** Manage products & suggested prices, record purchases (stock-in + attachments), manage suppliers/customers, create sales (Single/Bulk + Baki), collect Baki & pay suppliers, view operational reports, void sales (logged in audit).
- **`STAFF`:** Create customers, create sales (Single/Bulk + manual price + Baki within credit limit), collect Baki (if permitted), view product stock & suggested Single/Bulk rates (**purchase cost & profit margins stripped from API responses**). Cannot void documents, alter stock manually, or view audit logs.
- **Per-User Permission Overrides:** Owners can grant/revoke individual capabilities per staff member, with daily user-wise Cash/bKash/Bank/Baki collection summaries.

### 4.2 Product Catalog & Dual Pricing (Piece-Based)
- Products tracked cleanly in single units (`unit_label`: e.g., `pc`, `kg`, `ltr`, `mtr` — no carton multiplier).
- Fields: `name`, `sku`, `barcode` (optional), `category`, `suggested_single_price`, `suggested_bulk_price`, optional `min_single_price` & `min_bulk_price`, `weighted_avg_cost`, `current_stock`, `reorder_level`, `is_active`.

### 4.3 Suppliers & Stock-In (Purchases + Attachments)
- Supplier directory + **Inline Quick-Create Supplier** inside the Stock-In flow.
- Purchase entry: supplier, date, bill reference, products, `qty (pc)`, `unit_cost`, payment status (**Paid / Partial / Due**), and **multi-file attachments** (memos, challans, PDF invoices).
- Atomic Stock-In updates `products.current_stock`, recalculates `weighted_avg_cost`, writes `PURCHASE_IN` ledger rows, and updates `suppliers.current_payable`.

### 4.4 Customers & "Hisab Khata" (Baki / Credit Ledger)
- Customer directory (`name`, `phone`, `customer_type`, `address`, `credit_limit`, `current_due`, `notes`) + **Inline Quick-Create Customer** inside POS + `Walk-in Customer` (cash-only).
- Customer profile shows total purchases, paid total, current Baki balance, payment history, and last sold prices per product.
- Baki policy: Walk-in customers cannot buy on credit; exceeding `credit_limit` blocks `STAFF` or logs an `OWNER`/`MANAGER` override.

### 4.5 Dual-Mode POS Billing (Single vs. Bulk + Manual Price + Baki)
- Select Customer -> Choose **Sale Mode (`SINGLE` or `BULK`)** (invoice-level with optional per-line override).
- Product picker displays available stock (`pc`) and auto-suggests `suggested_single_price` or `suggested_bulk_price` (plus optional last sold price to that customer).
- User **manually types `unit_price` by hand** with live margin guardrails (normal / below-suggested / below-cost warning).
- Supports **Paid / Partial / Full Baki**, multiple payment channels (`CASH`, `BKASH`, `NAGAD`, `BANK`, `CARD`), and printable receipt/invoice.

### 4.6 Payments, Document Voiding & Reports
- Standalone **Customer Baki Collection** & **Supplier Payment** endpoints.
- **No hard deletes on finalized invoices:** Authorized `OWNER`/`MANAGER` can void with mandatory reason, reversing stock & balances atomically.
- Reports: Dashboard KPIs, Single vs. Bulk Revenue/Profit, Cash vs. Baki trends, Staff-wise Daily Collections, Price Variance / Below-Cost Audit Report, Low Stock & Valuation.

---

## 5. PostgreSQL Database Architecture

```mermaid
erDiagram
    ROLES ||--o{ USERS : "assigned_to"
    ROLES ||--o{ ROLE_PERMISSIONS : "grants"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "mapped_in"
    USERS ||--o{ USER_PERMISSION_OVERRIDES : "has"
    USERS ||--o{ SESSIONS : "owns"
    USERS ||--o{ AUDIT_LOGS : "performs"

    SUPPLIERS ||--o{ PURCHASES : "supplies"
    SUPPLIERS ||--o{ SUPPLIER_PAYMENTS : "receives"
    PURCHASES ||--|{ PURCHASE_ITEMS : "contains"
    PURCHASES ||--o{ PURCHASE_ATTACHMENTS : "attaches"

    CATEGORIES ||--o{ PRODUCTS : "groups"
    PRODUCTS ||--o{ PURCHASE_ITEMS : "stocked_via"
    PRODUCTS ||--o{ SALE_ITEMS : "sold_via"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "tracks"

    CUSTOMERS ||--o{ SALES : "places"
    CUSTOMERS ||--o{ CUSTOMER_PAYMENTS : "pays"
    SALES ||--|{ SALE_ITEMS : "contains"
    SALES ||--o{ CUSTOMER_PAYMENTS : "settled_by"

    USERS {
        uuid id PK
        varchar name
        varchar email UK
        varchar phone
        text password_hash
        uuid role_id FK
        boolean is_active
        integer failed_attempts
        timestamptz locked_until
        timestamptz last_login_at
    }

    ROLES {
        uuid id PK
        varchar code UK
        varchar name
        boolean is_system
    }

    PERMISSIONS {
        uuid id PK
        varchar key UK
        varchar module
        varchar description
    }

    SESSIONS {
        uuid id PK
        uuid user_id FK
        text refresh_token_hash UK
        uuid token_family_id
        boolean is_revoked
        inet ip_address
        text user_agent
        timestamptz expires_at
    }

    PRODUCTS {
        uuid id PK
        uuid category_id FK
        varchar sku UK
        varchar barcode
        varchar name
        varchar unit_label
        numeric suggested_single_price
        numeric suggested_bulk_price
        numeric min_single_price
        numeric min_bulk_price
        numeric weighted_avg_cost
        numeric current_stock
        numeric reorder_level
        boolean is_active
        timestamptz deleted_at
    }

    SUPPLIERS {
        uuid id PK
        varchar name
        varchar phone
        varchar company_name
        text address
        numeric current_payable
        boolean is_active
    }

    PURCHASES {
        uuid id PK
        varchar purchase_no UK
        uuid supplier_id FK
        varchar supplier_invoice_no
        date purchase_date
        numeric total_amount
        numeric paid_amount
        numeric due_amount
        varchar payment_status
        varchar status
        uuid created_by FK
        timestamptz voided_at
        uuid voided_by FK
        text void_reason
    }

    PURCHASE_ITEMS {
        uuid id PK
        uuid purchase_id FK
        uuid product_id FK
        numeric qty
        numeric unit_cost
        numeric line_total
    }

    PURCHASE_ATTACHMENTS {
        uuid id PK
        uuid purchase_id FK
        varchar original_filename
        varchar storage_key UK
        varchar mime_type
        bigint file_size_bytes
        varchar sha256_checksum
        uuid uploaded_by FK
        timestamptz created_at
    }

    CUSTOMERS {
        uuid id PK
        varchar name
        varchar phone UK
        varchar customer_type
        text address
        numeric credit_limit
        numeric current_due
        boolean is_walk_in
        boolean is_active
    }

    SALES {
        uuid id PK
        varchar invoice_no UK
        uuid customer_id FK
        varchar default_sale_mode
        numeric subtotal_amount
        numeric discount_amount
        numeric total_amount
        numeric paid_amount
        numeric due_amount
        varchar payment_status
        varchar status
        uuid created_by FK
        timestamptz voided_at
        uuid voided_by FK
        text void_reason
    }

    SALE_ITEMS {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        varchar sale_mode
        numeric qty
        numeric suggested_price_snapshot
        numeric unit_price
        numeric unit_cost_snapshot
        numeric line_total
    }

    CUSTOMER_PAYMENTS {
        uuid id PK
        varchar receipt_no UK
        uuid customer_id FK
        uuid sale_id FK
        numeric amount
        varchar payment_method
        varchar reference_no
        text notes
        uuid received_by FK
        timestamptz paid_at
    }

    SUPPLIER_PAYMENTS {
        uuid id PK
        varchar voucher_no UK
        uuid supplier_id FK
        uuid purchase_id FK
        numeric amount
        varchar payment_method
        varchar reference_no
        uuid paid_by FK
        timestamptz paid_at
    }

    STOCK_MOVEMENTS {
        uuid id PK
        uuid product_id FK
        varchar movement_type
        numeric qty_delta
        numeric balance_after
        numeric unit_cost
        varchar reference_type
        uuid reference_id
        uuid created_by FK
        timestamptz created_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        varchar action
        varchar entity_type
        uuid entity_id
        jsonb before_state
        jsonb after_state
        inet ip_address
        varchar request_id
        timestamptz created_at
    }
```

### Transactional Integrity Sequence (Dual-Mode Baki Sale)

```mermaid
sequenceDiagram
    actor Staff as "Staff / Manager / Owner"
    participant UI as "Next.js POS UI"
    participant API as "Express Sales Service"
    participant DB as "PostgreSQL (ACID Tx)"

    Staff->>UI: "Choose Customer, BULK/SINGLE, Qty (pc), Manual Price, Paid Amount (0..Total)"
    UI->>API: "POST /api/v1/sales + Idempotency-Key + CSRF + HttpOnly Cookie"
    API->>API: "Verify JWT + RBAC ('sales:create') + Zod (.strict)"
    API->>DB: "BEGIN TRANSACTION"
    API->>DB: "Check idempotency_keys for replay"
    API->>DB: "Lock customer row & product rows (ORDER BY id FOR UPDATE)"
    API->>DB: "Verify stock >= qty, Walk-in != Baki, credit_limit policy, recompute totals"
    alt "Stock / Credit Policy Violation"
        API->>DB: "ROLLBACK"
        API-->>UI: "409 Conflict / 422 Policy Error"
    else "Authorized & Valid"
        API->>DB: "INSERT sales + sale_items (suggested + manual + cost snapshots)"
        API->>DB: "UPDATE products.current_stock & customers.current_due"
        API->>DB: "INSERT stock_movements + customer_payments (if paid > 0) + audit_logs"
        API->>DB: "COMMIT"
        API-->>UI: "201 Created (Printable Invoice + Baki Balance)"
    end
```

---

## 6. High-Priority Security & Token-Based Auth Architecture

### 6.1 Token-Based Authentication, Sessions & Multi-User Hardening

| Layer | Security Control |
| :--- | :--- |
| **Token Architecture (JWT + Rotating Refresh)** | **Short-lived JWT Access Token** (`15 min` TTL, pinned algorithm `HS256`/`EdDSA` — rejecting `alg: none`, with `sub`, `roleCode`, `sessionId`, `jti`, `iss`, `aud`) + **Opaque 256-bit Refresh Token** (`7 days` TTL). |
| **Hybrid Secure Transport (Next.js + Swagger/API)** | **Next.js Web UI:** Access & Refresh tokens are stored in `HttpOnly`, `Secure`, `SameSite=Lax` (`__Host-` over HTTPS) cookies — **never in `localStorage`/`sessionStorage`** (XSS-proof). **Swagger UI & API Clients:** `authenticate` middleware also accepts `Authorization: Bearer <accessToken>` for OpenAPI `BearerAuth` testing and future mobile/POS apps. |
| **Refresh Token Rotation & Theft Detection** | Refresh tokens are stored **SHA-256 hashed** in `sessions` with a `token_family_id`. Every `POST /api/v1/auth/refresh` rotates the refresh token and revokes the old one. **Replaying a previously rotated token immediately revokes the entire session family** and logs a `CRITICAL` security alert. |
| **Instant Revocation (JTI + Session Kill Switch)** | Logging out (`POST /api/v1/auth/logout`), changing password, or disabling a Staff account (`isActive: false`) immediately revokes active DB sessions and blacklists the active `jti` until expiry so stolen access tokens stop working immediately. |
| **Password Security** | **Argon2id** (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`). Minimum 12-char password policy; admin-created staff accounts flagged `must_change_password = true` on first login. |
| **Brute-Force Defense** | Dual-key rate limiting (`IP` + normalized email) via `rate-limiter-flexible`, plus DB `failed_attempts` & `locked_until` progressive cooldowns. |

### 6.2 Authorization (RBAC), Anti-Fraud & API Hardening

- **Deny-by-Default RBAC + Per-User Overrides:** Every route explicitly chains `authenticate` -> `authorize('module:action')`. Effective permissions = `(role_permissions ∪ granted_overrides) \ revoked_overrides`.
- **DTO Field Stripping (Cost Confidentiality):** Purchase costs (`weightedAvgCost`, `unitCostSnapshot`, supplier payables) are stripped at the DTO/serializer layer unless the user holds `inventory:view_cost` / `reports:view_profit`.
- **Mass Assignment & Authoritative Math:** All Zod schemas use `.strict()`. Client-sent totals, due amounts, cost snapshots, or status flags are rejected/ignored — Express recomputes everything inside the DB transaction using `decimal.js`.
- **CSRF & Origin Protection:** Double-submit CSRF cookie + `X-CSRF-Token` header verification + strict `Origin`/`Referer` allowlist on cookie-authenticated state-mutating requests.
- **Idempotency Keys:** `POST /api/v1/sales`, `POST /api/v1/purchases`, `POST /api/v1/customer-payments`, and `POST /api/v1/supplier-payments` require an `Idempotency-Key` UUID header backed by `idempotency_keys` to guarantee zero duplicate stock deductions or Baki charges on retries.
- **HTTP Hardening & Swagger Gate:** `helmet()` (strict CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`), `hpp()`, `express.json({ limit: '100kb' })`, strict CORS allowlist. **Swagger (`/api-docs`) is disabled by default in production** (`ENABLE_SWAGGER=false`) or gated behind `OWNER` auth.

### 6.3 Purchase Attachment Upload Security Pipeline

1. **Strict MIME & Binary Allowlist:** `image/jpeg`, `image/png`, `image/webp`, `application/pdf` only (NO SVG, HTML, or executables).
2. **Magic-Byte Inspection:** Verify actual binary file headers via `file-type` — ignore client-supplied filename extension and MIME header.
3. **Image Re-encoding (`sharp`):** Decode and re-encode every uploaded image to strip EXIF/GPS metadata and neutralize embedded scripts/polyglots.
4. **Size Caps & Private Storage:** Max `5 MB` per file, max `5` files per purchase. Saved outside webroot (`backend/storage/private` or private S3/MinIO) under random UUID paths with `SHA-256` checksum.
5. **Authenticated Download Only:** Served exclusively via `GET /api/v1/purchases/:purchaseId/attachments/:attachmentId` after token auth + `purchases:read` check, with `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment`, and `Cache-Control: private, no-store`.

### 6.4 Database, Logging & Frontend Security

- **Zero SQL Injection:** 100% parameterized Drizzle queries; runtime Postgres user has least privilege (`SELECT, INSERT, UPDATE` only — no `DROP`, `ALTER`, or `SUPERUSER`).
- **Redacted Logging:** `pino` automatically redacts `cookie`, `authorization`, `password`, `token`, `accessToken`, `refreshToken`. Every log line carries `X-Request-Id`.
- **Safe Error Handling:** Global error middleware emits consistent Problem Details without leaking stack traces, SQL constraints, or file paths in production.
- **Frontend Safety:** Server secrets remain strictly in `backend/.env` (never `NEXT_PUBLIC_*`); Next.js `middleware.ts` guards dashboard routes; CSV exports neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`).

---

## 7. API Conventions, Naming Standards & Swagger Registry (`/api/v1`)

### 7.1 Naming & Contract Conventions

- **URL Paths:** Plural `kebab-case` nouns (`/api/v1/customer-payments`, `/api/v1/stock-movements`, `/api/v1/audit-logs`), `:resourceId` camelCase route parameters (`:saleId`, `:purchaseId`, `:attachmentId`).
- **JSON Payloads & Query Params:** Strict `camelCase` (`suggestedSinglePrice`, `suggestedBulkPrice`, `paidAmount`, `dueAmount`, `saleMode`).
- **PostgreSQL Tables & Columns:** Strict `snake_case` (`suggested_single_price`, `current_stock`, `current_due`).
- **Standard Response Envelope:**
  - Success: `{ "success": true, "data": { ... }, "meta": { "page": 1, "limit": 20, "total": 140, "totalPages": 7 } }`
  - Error: `{ "success": false, "error": { "code": "INSUFFICIENT_STOCK", "message": "...", "details": [...], "requestId": "..." } }`
- **Swagger / OpenAPI 3.1 Security Scheme:** Registered `BearerAuth` (`http`, `bearer`, `JWT`) + `CookieAuth` (`apiKey` in cookie) generated directly from Zod schemas.

### 7.2 Complete Endpoint Map

| Domain | Method & Endpoint | Permission Key | Notes |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/v1/health` | Public | Liveness + DB readiness probe (no sensitive info). |
| **Auth** | `POST /api/v1/auth/login` | Public (Rate-limited) | Verifies Argon2id password; returns user + sets HttpOnly cookies & Bearer token option. |
| **Auth** | `POST /api/v1/auth/refresh` | Refresh Token | Rotates refresh token; detects reuse across token family. |
| **Auth** | `POST /api/v1/auth/logout` | Authenticated | Revokes current session family + blacklists `jti`. |
| **Auth** | `GET /api/v1/auth/me` | Authenticated | Returns current user profile, role & resolved permissions. |
| **Auth** | `POST /api/v1/auth/change-password` | Authenticated | Verifies old password, updates Argon2id hash, revokes other sessions. |
| **Users & RBAC** | `GET /api/v1/users` · `POST /api/v1/users` | `users:read` / `users:create` | Owner manages staff/manager accounts. |
| **Users & RBAC** | `PATCH /api/v1/users/:userId` | `users:update` | Update role, active status (revokes sessions on disable). |
| **Users & RBAC** | `PUT /api/v1/users/:userId/permissions` | `users:manage_permissions` | Set per-user permission overrides (`grant` / `revoke`). |
| **Roles** | `GET /api/v1/roles` · `PATCH /api/v1/roles/:roleId/permissions` | `roles:read` / `roles:update` | View/configure base role permission matrix. |
| **Categories** | `GET /api/v1/categories` · `POST /api/v1/categories` · `PATCH /api/v1/categories/:categoryId` | `products:read` / `products:write` | Product categorization. |
| **Products** | `GET /api/v1/products` · `POST /api/v1/products` | `products:read` / `products:create` | Piece-based catalog (`suggestedSinglePrice`, `suggestedBulkPrice`). Cost stripped if no `inventory:view_cost`. |
| **Products** | `GET /api/v1/products/:productId` · `PATCH /api/v1/products/:productId` | `products:read` / `products:update` | Update product details & suggested rates (logged in audit). |
| **Stock Ledger** | `GET /api/v1/stock-movements` | `inventory:read` | Filterable immutable stock history (`PURCHASE_IN`, `SALE_OUT`, `VOID_REVERSAL`). |
| **Suppliers** | `GET /api/v1/suppliers` · `POST /api/v1/suppliers` · `PATCH /api/v1/suppliers/:supplierId` | `suppliers:read` / `suppliers:write` | Includes `currentPayable` balance. |
| **Suppliers** | `GET /api/v1/suppliers/:supplierId/ledger` | `suppliers:read` | Chronological purchases & supplier payments Khata. |
| **Purchases** | `GET /api/v1/purchases` · `POST /api/v1/purchases` | `purchases:read` / `purchases:create` | Stock-In + Paid/Partial/Due + attachments + `Idempotency-Key`. |
| **Purchases** | `GET /api/v1/purchases/:purchaseId` | `purchases:read` | Full purchase receipt & attachment list. |
| **Purchases** | `POST /api/v1/purchases/:purchaseId/attachments` | `purchases:update` | Upload challan/memo (`file-type` + `sharp` pipeline). |
| **Purchases** | `GET /api/v1/purchases/:purchaseId/attachments/:attachmentId` | `purchases:read` | Authenticated file stream (`nosniff`, `private, no-store`). |
| **Purchases** | `POST /api/v1/purchases/:purchaseId/void` | `purchases:void` | Atomic stock & payable reversal with mandatory reason. |
| **Customers** | `GET /api/v1/customers` · `POST /api/v1/customers` · `PATCH /api/v1/customers/:customerId` | `customers:read` / `customers:write` | Includes `creditLimit` & `currentDue` Baki balance. |
| **Customers** | `GET /api/v1/customers/:customerId/ledger` | `customers:read` | Chronological sales, payments & customer-specific last product price. |
| **Sales** | `GET /api/v1/sales` · `POST /api/v1/sales` | `sales:read` / `sales:create` | Dual-mode (`SINGLE`/`BULK`), manual `unitPrice`, Paid/Partial/Due Baki, `FOR UPDATE` lock, `Idempotency-Key`. |
| **Sales** | `GET /api/v1/sales/:saleId` | `sales:read` | Printable invoice payload. |
| **Sales** | `POST /api/v1/sales/:saleId/void` | `sales:void` | Atomic stock & customer Baki reversal with mandatory reason. |
| **Payments** | `GET /api/v1/customer-payments` · `POST /api/v1/customer-payments` | `payments:read` / `payments:collect` | Collect customer Baki (`Idempotency-Key`). |
| **Payments** | `GET /api/v1/supplier-payments` · `POST /api/v1/supplier-payments` | `payments:read` / `payments:pay_supplier` | Pay supplier dues (`Idempotency-Key`). |
| **Reports** | `GET /api/v1/reports/dashboard` | `reports:dashboard` | KPIs, Single vs. Bulk & Cash vs. Baki charts. |
| **Reports** | `GET /api/v1/reports/staff-collections` | `reports:staff_collections` | Staff-wise Cash/bKash/Bank/Baki shift summary. |
| **Reports** | `GET /api/v1/reports/price-variances` | `reports:price_variances` | Manual prices deviating from suggested or below purchase cost. |
| **Audit Logs** | `GET /api/v1/audit-logs` | `audit:read` | Immutable security & operational audit trail (`OWNER`). |

---

## 8. Professional Two-Folder Project Structure (`backend/` & `frontend/`)

```text
Hisab Khata/
├── ARCHITECTURE_AND_PLAN.md              # System architecture, DB ERD & security specification
├── docker-compose.yml                    # PostgreSQL 16 + optional MinIO + Backend + Frontend
├── .gitignore
│
├── backend/                              # Express.js + TypeScript + PostgreSQL + Swagger API
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   ├── drizzle.config.ts
│   ├── storage/
│   │   └── private/                      # Outside webroot: sanitized UUID purchase attachments
│   ├── src/
│   │   ├── app.ts                        # Express bootstrap, middleware chain, route mounting
│   │   ├── server.ts                     # HTTP listener, graceful shutdown, DB pool close
│   │   ├── config/
│   │   │   ├── env.ts                    # Startup Zod validation (enforces >=32-byte secrets)
│   │   │   ├── database.ts               # pg Pool + Drizzle instance
│   │   │   ├── logger.ts                 # Pino JSON logger with secret/cookie redaction
│   │   │   ├── cors.ts                   # Strict origin allowlist
│   │   │   └── swagger.ts                # OpenAPI 3.1 generator from Zod + BearerAuth/CookieAuth
│   │   ├── common/
│   │   │   ├── errors/                   # AppError, ConflictError, UnauthorizedError, ForbiddenError
│   │   │   ├── http/                     # apiResponse.ts, asyncHandler.ts
│   │   │   ├── utils/                    # decimal.ts, pagination.ts, crypto.ts (SHA-256, tokens)
│   │   │   └── constants/                # permissions.ts, roles.ts, movementTypes.ts
│   │   ├── db/
│   │   │   ├── index.ts
│   │   │   ├── schema/                   # users, roles, sessions, products, suppliers, purchases, customers, sales, payments, stockMovements, auditLogs, idempotencyKeys
│   │   │   ├── migrations/               # Drizzle SQL migrations
│   │   │   └── seeds/                    # defaultRolesAndPermissions.seed.ts, ownerBootstrap.seed.ts
│   │   ├── middleware/
│   │   │   ├── requestId.ts              # Injects X-Request-Id correlation header
│   │   │   ├── securityHeaders.ts        # Helmet CSP, HSTS, nosniff, hpp
│   │   │   ├── rateLimiter.ts            # Global + strict Auth/Login rate limiters
│   │   │   ├── authenticate.ts           # Verifies Bearer JWT or HttpOnly Cookie + JTI/Session status
│   │   │   ├── authorize.ts              # RBAC + per-user override permission guard
│   │   │   ├── csrfGuard.ts              # Origin check + double-submit CSRF token validation
│   │   │   ├── validateRequest.ts        # Strict Zod body/query/params validator
│   │   │   ├── idempotency.ts            # Idempotency-Key deduplication for financial writes
│   │   │   ├── uploadMiddleware.ts       # Multer limits (5MB, max 5 files)
│   │   │   └── errorHandler.ts           # Safe production RFC-style error serializer
│   │   ├── infrastructure/
│   │   │   ├── storage/                  # storage.interface.ts, localStorage.provider.ts, s3Storage.provider.ts
│   │   │   └── media/                    # fileSanitizer.ts (file-type magic bytes + sharp EXIF strip)
│   │   └── modules/
│   │       ├── auth/                     # auth.routes.ts, auth.schema.ts, auth.controller.ts, auth.service.ts, session.repository.ts
│   │       ├── users/                    # users.routes.ts, users.schema.ts, users.controller.ts, users.service.ts, users.repository.ts
│   │       ├── roles/
│   │       ├── categories/
│   │       ├── products/                 # includes cost-stripping DTO mapper
│   │       ├── suppliers/
│   │       ├── purchases/                # includes attachment controller & service
│   │       ├── customers/                # includes Khata ledger & last-price lookup
│   │       ├── sales/                    # ACID transaction, FOR UPDATE locks, Baki & snapshots
│   │       ├── customer-payments/
│   │       ├── supplier-payments/
│   │       ├── stock-movements/
│   │       ├── reports/
│   │       └── audit-logs/
│   └── tests/
│       ├── unit/                         # decimal math, RBAC resolver, file sanitizer
│       └── integration/                  # auth rotation, upload security, concurrent stock & Baki races
│
└── frontend/                             # Next.js 15+ (App Router, TypeScript, CriptonHRIS UI)
    ├── .env.example                      # NEXT_PUBLIC_APP_NAME, API_INTERNAL_URL (server-only)
    ├── package.json
    ├── tsconfig.json
    ├── next.config.ts                    # Strict CSP & security headers
    ├── public/
    └── src/
        ├── middleware.ts                 # Edge session route guard (/login vs dashboard)
        ├── app/
        │   ├── globals.css               # Tailwind v4 + CriptonHRIS OKLCH tokens + 14px root scale
        │   ├── layout.tsx                # Inter font (400..800), ThemeProvider, QueryProvider, Toaster
        │   ├── login/page.tsx            # AuroraCanvas login + HttpOnly token session
        │   └── (dashboard)/
        │       ├── layout.tsx            # Shell: AppSidebar (w-64) + AppTopbar (h-14, ⌘K)
        │       ├── page.tsx              # 6-col Tinted KPI Cards + Single/Bulk & Baki Charts
        │       ├── pos/page.tsx          # Keyboard Dual-Mode Sale (Single/Bulk) + Manual Price + Baki
        │       ├── products/page.tsx     # Catalog + Suggested Single/Bulk Rates + Stock Ledger
        │       ├── purchases/            # Stock-In entry + Quick Supplier + Attachment Upload/Viewer
        │       ├── suppliers/            # Supplier Directory & Payables Khata
        │       ├── customers/            # Customer Directory, Credit Limits & Baki Khata
        │       ├── sales/                # Invoice Registry, Print Receipt & Void Modal
        │       ├── payments/             # Baki Collection & Supplier Payment Vouchers
        │       ├── reports/              # Profit, Single vs Bulk, Staff Cash, Price Variance Reports
        │       └── admin/                # Multi-User Accounts, RBAC Matrix & Audit Logs
        ├── components/
        │   ├── layout/                   # AppSidebar.tsx, AppTopbar.tsx, GlobalSearchCmdK.tsx, ThemeToggle.tsx
        │   ├── ui/                       # shadcn/ui (New York): button, card, table, dialog, badge, input
        │   └── shared/                   # DataTable.tsx, KpiStatCard.tsx, StatusPill.tsx, PermissionGate.tsx
        ├── features/                     # Feature-scoped UI modules (pos/, purchases/, customers/, products/, admin/)
        ├── services/                     # apiClient.ts (auto token refresh + CSRF + Idempotency-Key) & typed API calls
        ├── schemas/                      # Client-side Zod form validation schemas
        ├── hooks/                        # useAuth.ts, usePermissions.ts, useDebounce.ts
        ├── lib/                          # formatCurrency.ts, cn.ts, exportCsvSafe.ts
        └── types/                        # TypeScript interfaces matching Swagger API contracts
```

---

## 9. Phased Execution Roadmap

| Stage | Deliverables | Security & Correctness Verification Gate |
| :--- | :--- | :--- |
| **Stage 1: Backend Core, DB & Token Security** | `backend/` scaffold, Postgres Docker, Drizzle schema + migrations + RBAC seed, Express middleware stack (`helmet`, `cors`, `csrf`, `pino`, Zod-OpenAPI Swagger), Argon2id Auth + JWT + Rotating Refresh Token + JTI revocation, Multi-user RBAC & `audit_logs`. | Integration tests: brute-force lockout, refresh token reuse revocation, Bearer & Cookie auth, RBAC `403` isolation, Swagger OpenAPI validation. |
| **Stage 2: Products, Suppliers & Stock-In** | Piece-based Products CRUD (`suggestedSinglePrice`, `suggestedBulkPrice`), Categories, Suppliers CRUD, Purchases + ACID Stock-In (`stock_movements` + `weighted_avg_cost` + Payables), Secure Attachment pipeline (`file-type` + `sharp` + private storage). | Malicious upload rejection tests (spoofed MIME, SVG/HTML, oversized, path traversal), attachment authorization check. |
| **Stage 3: Customers, Baki & Dual-Mode Sales** | Customers CRUD + Credit Limits, Dual-Mode (`SINGLE`/`BULK`) Sales with manual `unitPrice`, Paid/Partial/Due Baki, `FOR UPDATE` row locking, `Idempotency-Key`, Customer/Supplier Payments, Voiding, Staff Collection & Price Variance reports. | Parallel checkout race-condition test, negative-stock rejection, Walk-in Baki rejection, cost-hiding test for `STAFF`, idempotency replay test. |
| **Stage 4: `frontend/` Next.js (CriptonHRIS UI) & E2E** | `frontend/` scaffold, OKLCH `globals.css` + Inter `14px`, `AppSidebar` (`w-64`), `AppTopbar` (`h-14` + `⌘K`), Aurora Login, Tinted KPI Sparkline Cards, Stock-In + Attachments UI, Dual-Mode POS + Baki UI, User Management RBAC UI, Print Invoice. | End-to-end flows across Purchase -> Stock-In -> Bulk/Single Manual Sale (Paid & Baki) -> Baki Collection -> Void -> Audit Log. |
