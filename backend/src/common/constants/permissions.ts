export const ROLE_CODES = {
  OWNER: "OWNER",
  MANAGER: "MANAGER",
  STAFF: "STAFF",
} as const;

export type RoleCode = (typeof ROLE_CODES)[keyof typeof ROLE_CODES];

export const PERMISSIONS = {
  // User & RBAC Governance
  USERS_READ: "users:read",
  USERS_CREATE: "users:create",
  USERS_UPDATE: "users:update",
  USERS_MANAGE_PERMISSIONS: "users:manage_permissions",
  ROLES_READ: "roles:read",
  ROLES_UPDATE: "roles:update",

  // Products & Inventory
  PRODUCTS_READ: "products:read",
  PRODUCTS_CREATE: "products:create",
  PRODUCTS_UPDATE: "products:update",
  INVENTORY_READ: "inventory:read",
  INVENTORY_VIEW_COST: "inventory:view_cost",

  // Suppliers & Procurement
  SUPPLIERS_READ: "suppliers:read",
  SUPPLIERS_WRITE: "suppliers:write",
  PURCHASES_READ: "purchases:read",
  PURCHASES_CREATE: "purchases:create",
  PURCHASES_UPDATE: "purchases:update",
  PURCHASES_VOID: "purchases:void",

  // Customers & Dual-Mode Sales
  CUSTOMERS_READ: "customers:read",
  CUSTOMERS_WRITE: "customers:write",
  SALES_READ: "sales:read",
  SALES_CREATE: "sales:create",
  SALES_VOID: "sales:void",
  SALES_OVERRIDE_CREDIT_LIMIT: "sales:override_credit_limit",

  // Hisab Khata Payments & Expenses
  PAYMENTS_READ: "payments:read",
  PAYMENTS_COLLECT: "payments:collect",
  PAYMENTS_PAY_SUPPLIER: "payments:pay_supplier",
  EXPENSES_READ: "expenses:read",
  EXPENSES_WRITE: "expenses:write",
  EXPENSES_VOID: "expenses:void",

  // Reports & Security Audit
  REPORTS_DASHBOARD: "reports:dashboard",
  REPORTS_VIEW_PROFIT: "reports:view_profit",
  REPORTS_STAFF_COLLECTIONS: "reports:staff_collections",
  REPORTS_PRICE_VARIANCES: "reports:price_variances",
  AUDIT_READ: "audit:read",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: Array<{
  key: PermissionKey;
  module: string;
  description: string;
}> = [
  { key: PERMISSIONS.USERS_READ, module: "users", description: "View user accounts and roles" },
  { key: PERMISSIONS.USERS_CREATE, module: "users", description: "Create manager and staff accounts" },
  { key: PERMISSIONS.USERS_UPDATE, module: "users", description: "Update or deactivate user accounts" },
  {
    key: PERMISSIONS.USERS_MANAGE_PERMISSIONS,
    module: "users",
    description: "Grant or revoke per-user permission overrides",
  },
  { key: PERMISSIONS.ROLES_READ, module: "roles", description: "View role permission matrix" },
  { key: PERMISSIONS.ROLES_UPDATE, module: "roles", description: "Modify role default permissions" },

  { key: PERMISSIONS.PRODUCTS_READ, module: "products", description: "View product catalog and suggested prices" },
  { key: PERMISSIONS.PRODUCTS_CREATE, module: "products", description: "Create new products" },
  { key: PERMISSIONS.PRODUCTS_UPDATE, module: "products", description: "Update product details and suggested prices" },
  { key: PERMISSIONS.INVENTORY_READ, module: "inventory", description: "View stock levels and stock movement ledger" },
  {
    key: PERMISSIONS.INVENTORY_VIEW_COST,
    module: "inventory",
    description: "View purchase costs and weighted average cost",
  },

  { key: PERMISSIONS.SUPPLIERS_READ, module: "suppliers", description: "View suppliers and payables" },
  { key: PERMISSIONS.SUPPLIERS_WRITE, module: "suppliers", description: "Create and edit suppliers" },
  { key: PERMISSIONS.PURCHASES_READ, module: "purchases", description: "View purchase invoices and attachments" },
  { key: PERMISSIONS.PURCHASES_CREATE, module: "purchases", description: "Record stock-in purchases" },
  { key: PERMISSIONS.PURCHASES_UPDATE, module: "purchases", description: "Upload purchase attachments" },
  { key: PERMISSIONS.PURCHASES_VOID, module: "purchases", description: "Void finalized purchases" },

  { key: PERMISSIONS.CUSTOMERS_READ, module: "customers", description: "View customers and Baki balances" },
  { key: PERMISSIONS.CUSTOMERS_WRITE, module: "customers", description: "Create and edit customer profiles" },
  { key: PERMISSIONS.SALES_READ, module: "sales", description: "View sales invoices and receipts" },
  { key: PERMISSIONS.SALES_CREATE, module: "sales", description: "Create single/bulk sales with manual pricing" },
  { key: PERMISSIONS.SALES_VOID, module: "sales", description: "Void finalized sales" },
  {
    key: PERMISSIONS.SALES_OVERRIDE_CREDIT_LIMIT,
    module: "sales",
    description: "Approve Baki sales exceeding customer credit limit",
  },

  { key: PERMISSIONS.PAYMENTS_READ, module: "payments", description: "View Baki collections and supplier payments" },
  { key: PERMISSIONS.PAYMENTS_COLLECT, module: "payments", description: "Collect customer Baki payments" },
  { key: PERMISSIONS.PAYMENTS_PAY_SUPPLIER, module: "payments", description: "Disburse supplier due payments" },
  { key: PERMISSIONS.EXPENSES_READ, module: "expenses", description: "View operating expenses" },
  { key: PERMISSIONS.EXPENSES_WRITE, module: "expenses", description: "Record operating expenses" },
  { key: PERMISSIONS.EXPENSES_VOID, module: "expenses", description: "Void recorded operating expenses" },

  { key: PERMISSIONS.REPORTS_DASHBOARD, module: "reports", description: "Access dashboard metrics" },
  { key: PERMISSIONS.REPORTS_VIEW_PROFIT, module: "reports", description: "View gross profit and margin analytics" },
  {
    key: PERMISSIONS.REPORTS_STAFF_COLLECTIONS,
    module: "reports",
    description: "View user-wise cash and Baki collection summaries",
  },
  {
    key: PERMISSIONS.REPORTS_PRICE_VARIANCES,
    module: "reports",
    description: "View manual selling price variance & below-cost audit reports",
  },
  { key: PERMISSIONS.AUDIT_READ, module: "audit", description: "View immutable security and operational audit logs" },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleCode, PermissionKey[]> = {
  OWNER: ALL_PERMISSIONS.map((p) => p.key),
  MANAGER: [
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.PRODUCTS_CREATE,
    PERMISSIONS.PRODUCTS_UPDATE,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_VIEW_COST,
    PERMISSIONS.SUPPLIERS_READ,
    PERMISSIONS.SUPPLIERS_WRITE,
    PERMISSIONS.PURCHASES_READ,
    PERMISSIONS.PURCHASES_CREATE,
    PERMISSIONS.PURCHASES_UPDATE,
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.CUSTOMERS_WRITE,
    PERMISSIONS.SALES_READ,
    PERMISSIONS.SALES_CREATE,
    PERMISSIONS.SALES_VOID,
    PERMISSIONS.SALES_OVERRIDE_CREDIT_LIMIT,
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.PAYMENTS_COLLECT,
    PERMISSIONS.PAYMENTS_PAY_SUPPLIER,
    PERMISSIONS.EXPENSES_READ,
    PERMISSIONS.EXPENSES_WRITE,
    PERMISSIONS.EXPENSES_VOID,
    PERMISSIONS.REPORTS_DASHBOARD,
    PERMISSIONS.REPORTS_VIEW_PROFIT,
    PERMISSIONS.REPORTS_STAFF_COLLECTIONS,
    PERMISSIONS.REPORTS_PRICE_VARIANCES,
  ],
  STAFF: [
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.CUSTOMERS_WRITE,
    PERMISSIONS.SALES_READ,
    PERMISSIONS.SALES_CREATE,
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.PAYMENTS_COLLECT,
    PERMISSIONS.REPORTS_DASHBOARD,
  ],
};
