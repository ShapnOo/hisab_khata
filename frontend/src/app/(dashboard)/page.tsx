"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileSearch,
  Layers,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import { KpiStatGrid, type KpiStatItem } from "@/components/shared/KpiStatGrid";
import { useAuth } from "@/hooks/useAuth";

const overviewKpis: KpiStatItem[] = [
  {
    label: "Today Single Sales",
    value: "৳0.00",
    delta: "Slice 5",
    up: true,
    icon: ShoppingBag,
    tint: "primary",
    subText: "Retail piece billing",
    sparkSeed: 2,
  },
  {
    label: "Today Bulk Sales",
    value: "৳0.00",
    delta: "Slice 5",
    up: true,
    icon: Layers,
    tint: "info",
    subText: "Wholesale piece billing",
    sparkSeed: 5,
  },
  {
    label: "Total Stock Value",
    value: "৳0.00",
    delta: "Live in /products",
    up: true,
    icon: Package,
    tint: "violet",
    subText: "KPI rollup in Slice 5",
    sparkSeed: 4,
  },
  {
    label: "Customer Baki (Due)",
    value: "৳0.00",
    delta: "Live in /customers",
    up: false,
    icon: Wallet,
    tint: "warning",
    subText: "KPI rollup in Slice 5",
    sparkSeed: 3,
  },
  {
    label: "Supplier Payables",
    value: "৳0.00",
    delta: "Live in /suppliers",
    up: false,
    icon: Receipt,
    tint: "rose",
    subText: "KPI rollup in Slice 5",
    sparkSeed: 6,
  },
  {
    label: "Security Status",
    value: "Active",
    delta: "RBAC",
    up: true,
    icon: ShieldCheck,
    tint: "success",
    subText: "Argon2id + Token Rotation",
    sparkSeed: 8,
  },
];

export default function DashboardPage() {
  const { user, hasPermission } = useAuth();

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* CriptonHRIS-style Top Context Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border/60 rounded-2xl p-3 px-4 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-foreground">
              Slices 1–4 Active: RBAC, Catalog, Stock-In, Suppliers &amp; Customer Baki
            </div>
            <div className="text-[11px] text-muted-foreground font-medium">
              Signed in as <span className="font-bold text-foreground">{user?.name}</span> (
              {user?.roleCode}) · {user?.permissions.length ?? 0} active permissions
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasPermission("users:read") && (
            <Link
              href="/admin/users"
              className="h-8 px-3.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs flex items-center gap-1.5 hover:bg-primary/90 transition-colors"
            >
              <Users className="size-3.5" />
              Manage Users &amp; Roles
            </Link>
          )}
          {hasPermission("audit:read") && (
            <Link
              href="/admin/audit-logs"
              className="h-8 px-3.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <FileSearch className="size-3.5" />
              Audit Logs
            </Link>
          )}
        </div>
      </div>

      {/* 6-Column Tinted KPI Cards (CriptonHRIS Style) */}
      <KpiStatGrid items={overviewKpis} />

      {/* Page-by-Page Rollout Status & Live Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold tracking-tight text-foreground">
              Live Modules (Ready Now)
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-success/15 text-success text-[10px] font-bold">
              Slices 1–4 Complete
            </span>
          </div>
          <div className="space-y-2">
            {hasPermission("customers:read") && (
              <Link
                href="/customers"
                className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all"
              >
                <div>
                  <div className="text-xs font-bold text-foreground">
                    Customers &amp; Baki Khata Collections
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Manage buyer credit limits, opening Baki dues &amp; collection receipts
                  </div>
                </div>
                <ArrowRight className="size-4 text-primary shrink-0" />
              </Link>
            )}
            {hasPermission("purchases:create") && (
              <Link
                href="/purchases/new"
                className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all"
              >
                <div>
                  <div className="text-xs font-bold text-foreground">
                    New Multi-Item Stock-In Receive
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Stock in multiple products at once with challan attachments &amp; supplier payment
                  </div>
                </div>
                <ArrowRight className="size-4 text-primary shrink-0" />
              </Link>
            )}
            {hasPermission("suppliers:read") && (
              <Link
                href="/suppliers"
                className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all"
              >
                <div>
                  <div className="text-xs font-bold text-foreground">
                    Suppliers &amp; Multi-Receive Payments
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Track supplier payables and settle multiple receives in one voucher
                  </div>
                </div>
                <ArrowRight className="size-4 text-primary shrink-0" />
              </Link>
            )}
            {hasPermission("products:read") && (
              <Link
                href="/products"
                className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all"
              >
                <div>
                  <div className="text-xs font-bold text-foreground">
                    Product Catalog &amp; Suggested Rates
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Piece-based catalog with Single &amp; Wholesale suggested prices + stock history
                  </div>
                </div>
                <ArrowRight className="size-4 text-primary shrink-0" />
              </Link>
            )}
            {hasPermission("users:read") && (
              <Link
                href="/admin/users"
                className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all"
              >
                <div>
                  <div className="text-xs font-bold text-foreground">
                    Multi-User Accounts &amp; RBAC Matrix
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Create Manager &amp; Staff accounts, toggle status, and assign granular overrides
                  </div>
                </div>
                <ArrowRight className="size-4 text-primary shrink-0" />
              </Link>
            )}
            {hasPermission("audit:read") && (
              <Link
                href="/admin/audit-logs"
                className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all"
              >
                <div>
                  <div className="text-xs font-bold text-foreground">
                    Immutable Security Audit Logs
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Inspect logins, lockouts, token reuse alerts, and permission changes
                  </div>
                </div>
                <ArrowRight className="size-4 text-primary shrink-0" />
              </Link>
            )}
            <Link
              href="/profile"
              className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all"
            >
              <div>
                <div className="text-xs font-bold text-foreground">My Profile &amp; Password</div>
                <div className="text-[11px] text-muted-foreground">
                  Review your resolved permissions and rotate your password securely
                </div>
              </div>
              <ArrowRight className="size-4 text-primary shrink-0" />
            </Link>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold tracking-tight text-foreground">
              Upcoming Page Slices (Backend + Frontend Together)
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold">
              PostgreSQL Ready
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 text-xs">
            <div className="p-3 rounded-xl border border-border/60 bg-muted/25">
              <div className="font-bold text-foreground">Slice 5 · Dual-Mode POS &amp; Reports</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Single vs. Wholesale billing with manual unit price input, invoice print, profit variance &amp; live dashboard KPIs
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
