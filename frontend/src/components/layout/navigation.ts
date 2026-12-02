import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Users,
  BarChart3,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavSubItem {
  label: string;
  href: string;
  permission?: string;
  description?: string;
  badge?: string;
}

export interface NavItem {
  label: string;
  href?: string;
  icon: LucideIcon;
  permission?: string;
  badge?: string;
  subitems?: NavSubItem[];
}

export const SIDEBAR_NAV: NavItem[] = [
  {
    label: "Dashboard Overview",
    href: "/",
    icon: LayoutDashboard,
    permission: "reports:dashboard",
  },
  {
    label: "Quick POS Sale",
    href: "/pos",
    icon: ShoppingBag,
    permission: "sales:create",
  },
  {
    label: "Inventory & Stock-In",
    icon: Package,
    subitems: [
      {
        label: "Product Catalog",
        href: "/products",
        permission: "products:read",
        description: "Piece-based catalog with Single & Wholesale suggested rates",
      },
      {
        label: "Categories & Brands",
        href: "/categories",
        permission: "products:read",
        description: "Add, organize, and delete categories, subcategories & brands",
      },
      {
        label: "Stock-In / Purchases",
        href: "/purchases",
        permission: "purchases:read",
        description: "Supplier stock-in with challan & bill attachments",
      },
      {
        label: "New Stock-In Receive",
        href: "/purchases/new",
        permission: "purchases:create",
        description: "Record new supplier purchase & add stock",
      },
      {
        label: "Bill Submission",
        href: "/bill-submissions",
        permission: "purchases:read",
        description: "Combine supplier receives into a bill for Accounts with attachments",
      },
      {
        label: "Suppliers & Payables",
        href: "/suppliers",
        permission: "suppliers:read",
        description: "Manage suppliers & due balances",
      },
      {
        label: "Profit Payment",
        href: "/profit-payments",
        permission: "payments:pay_supplier",
        description: "Pay product profit across multiple challans with payment method & attachments",
      },
    ],
  },
  {
    label: "Customers & Baki",
    icon: Users,
    subitems: [
      {
        label: "Customers & Khata",
        href: "/customers",
        permission: "customers:read",
        description: "Customer directory, credit limits & Baki ledger",
      },
      {
        label: "Sales & Invoices",
        href: "/sales",
        permission: "sales:read",
        description: "Single/Bulk sales history, print & void",
      },
      {
        label: "Baki & Payments",
        href: "/payments",
        permission: "payments:read",
        description: "Supplier payment vouchers & customer Baki collections",
      },
      {
        label: "Operating Expenses",
        href: "/expenses",
        permission: "expenses:read",
        description: "Daily shop rent, salary, utilities & cash-out expenses",
      },
    ],
  },
  {
    label: "Reports & Analytics",
    icon: BarChart3,
    subitems: [
      {
        label: "Profit & Price Variance",
        href: "/reports",
        permission: "reports:view_profit",
        description: "Single vs. Bulk revenue, margin & manual price variance",
      },
    ],
  },
  {
    label: "Security & Access",
    icon: ShieldCheck,
    subitems: [
      {
        label: "User Management & RBAC",
        href: "/admin/users",
        permission: "users:read",
        description: "Manage Owner, Manager, Staff accounts & permission overrides",
      },
      {
        label: "Security Audit Logs",
        href: "/admin/audit-logs",
        permission: "audit:read",
        description: "Immutable log of logins, token alerts & actions",
      },
    ],
  },
  {
    label: "My Profile & Password",
    href: "/profile",
    icon: UserCog,
  },
];

export interface SearchableMenuEntry {
  label: string;
  parent: string;
  href: string;
  description?: string;
  permission?: string;
}

export function getSearchableMenus(): SearchableMenuEntry[] {
  const list: SearchableMenuEntry[] = [];
  for (const item of SIDEBAR_NAV) {
    if (item.href) {
      list.push({
        label: item.label,
        parent: "Workspace",
        href: item.href,
        permission: item.permission,
      });
    }
    if (item.subitems) {
      for (const sub of item.subitems) {
        list.push({
          label: sub.label,
          parent: item.label,
          href: sub.href,
          description: sub.description,
          permission: sub.permission,
        });
      }
    }
  }
  return list;
}
