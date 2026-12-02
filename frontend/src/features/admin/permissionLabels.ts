export const PERMISSION_LABELS: Record<string, { title: string; summary: string }> = {
  "audit:read": {
    title: "View Audit Logs",
    summary: "Inspect immutable security and operational audit trails",
  },
  "customers:read": {
    title: "View Customers & Baki",
    summary: "Browse customer directory, credit limits, and due balances",
  },
  "customers:write": {
    title: "Manage Customers",
    summary: "Create and edit customer profiles and credit limits",
  },
  "inventory:read": {
    title: "View Stock & Ledger",
    summary: "Monitor stock levels and stock movement history",
  },
  "inventory:view_cost": {
    title: "View Cost Prices",
    summary: "See purchase unit costs and weighted average costs",
  },
  "payments:collect": {
    title: "Collect Customer Baki",
    summary: "Receive customer Baki payments and issue receipts",
  },
  "payments:pay_supplier": {
    title: "Pay Suppliers",
    summary: "Disburse supplier vouchers across single or multiple receives",
  },
  "payments:read": {
    title: "View Payments & Vouchers",
    summary: "Access customer receipts and supplier payment vouchers",
  },
  "products:create": {
    title: "Add Products",
    summary: "Create new catalog items, categories, subcategories, and brands",
  },
  "products:read": {
    title: "View Product Catalog",
    summary: "Browse products, barcodes, SKUs, and suggested rates",
  },
  "products:update": {
    title: "Edit Products",
    summary: "Update product details, suggested rates, and active status",
  },
  "purchases:create": {
    title: "Stock-In Purchases",
    summary: "Record multi-item stock-in receives with challan attachments",
  },
  "purchases:read": {
    title: "View Stock-In History",
    summary: "Inspect purchase receives, supplier invoices, and attachments",
  },
  "purchases:update": {
    title: "Update Purchases",
    summary: "Upload or manage purchase receive attachments",
  },
  "purchases:void": {
    title: "Void Purchases",
    summary: "Cancel finalized stock-in receives and reverse stock/payables",
  },
  "reports:dashboard": {
    title: "Dashboard Overview",
    summary: "Access live dashboard KPIs and operational alerts",
  },
  "reports:price_variances": {
    title: "Price Variance Audit",
    summary: "Track manual unit price overrides and below-cost sales",
  },
  "reports:staff_collections": {
    title: "Staff Collections Report",
    summary: "Review user-wise billing, cash collected, and Baki given",
  },
  "reports:view_profit": {
    title: "Profit & Margin Reports",
    summary: "View COGS, gross profit, and margin analytics",
  },
  "roles:read": {
    title: "View Roles & Matrix",
    summary: "Inspect system/custom roles and assigned permissions",
  },
  "roles:update": {
    title: "Manage Roles & Permissions",
    summary: "Create custom roles and edit role permission matrices",
  },
  "sales:create": {
    title: "Create POS Sales",
    summary: "Bill Single & Wholesale invoices with custom unit prices",
  },
  "sales:override_credit_limit": {
    title: "Override Credit Limits",
    summary: "Approve Baki sales exceeding a customer's credit limit",
  },
  "sales:read": {
    title: "View Sales & Invoices",
    summary: "Browse sales history and print customer invoices",
  },
  "sales:void": {
    title: "Void Sales Invoices",
    summary: "Void completed invoices and restore stock & Baki balances",
  },
  "suppliers:read": {
    title: "View Suppliers & Payables",
    summary: "Browse supplier profiles and open payable balances",
  },
  "suppliers:write": {
    title: "Manage Suppliers",
    summary: "Create and edit supplier profiles and opening payables",
  },
  "users:create": {
    title: "Create User Accounts",
    summary: "Invite and provision new staff or manager accounts",
  },
  "users:manage_permissions": {
    title: "User Permission Overrides",
    summary: "Grant or revoke individual permissions for specific users",
  },
  "users:read": {
    title: "View User Accounts",
    summary: "Inspect staff accounts, roles, and active status",
  },
  "users:update": {
    title: "Edit User Accounts",
    summary: "Update user roles, profiles, and activate/deactivate access",
  },
  "expenses:read": {
    title: "View Operating Expenses",
    summary: "View recorded daily shop rent, salary, utilities & other expenses",
  },
  "expenses:write": {
    title: "Record Operating Expenses",
    summary: "Log new operating expenses that feed into Net Profit",
  },
  "expenses:void": {
    title: "Void Operating Expenses",
    summary: "Void mistaken expense entries with an audit reason",
  },
};

export const MODULE_DISPLAY_NAMES: Record<string, string> = {
  sales: "POS & Sales",
  products: "Product Catalog",
  inventory: "Inventory & Costing",
  purchases: "Stock-In & Purchases",
  customers: "Customers & Baki",
  suppliers: "Suppliers & Payables",
  payments: "Payments & Receipts",
  expenses: "Operating Expenses",
  reports: "Reports & Analytics",
  users: "User Management",
  roles: "Roles & Access Control",
  audit: "Security & Audit",
};

export function getPermissionMeta(key: string, fallbackDescription?: string) {
  const mapped = PERMISSION_LABELS[key];
  if (mapped) return mapped;
  const [, action = key] = key.split(":");
  const prettyTitle = action
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return {
    title: prettyTitle,
    summary: fallbackDescription || key,
  };
}

export function getModuleTitle(moduleKey: string) {
  return (
    MODULE_DISPLAY_NAMES[moduleKey.toLowerCase()] ||
    moduleKey.charAt(0).toUpperCase() + moduleKey.slice(1)
  );
}
