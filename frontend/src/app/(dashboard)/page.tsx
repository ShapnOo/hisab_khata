"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  FileSearch,
  Layers,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { KpiStatGrid, type KpiStatItem } from "@/components/shared/KpiStatGrid";
import { SaleInvoiceModal } from "@/features/sales/SaleInvoiceModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { reportsService } from "@/services";

export default function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => reportsService.getDashboard(),
    enabled: hasPermission("reports:dashboard"),
  });

  const overviewKpis: KpiStatItem[] = [
    {
      label: "Today Single Sales",
      value: isLoading ? "..." : formatCurrency(dashboard?.todaySingleSales ?? 0),
      delta: `${dashboard?.todaySingleCount ?? 0} invoices`,
      up: true,
      icon: ShoppingBag,
      tint: "primary",
      subText: "Retail piece billing",
      sparkSeed: 2,
    },
    {
      label: "Today Bulk Sales",
      value: isLoading ? "..." : formatCurrency(dashboard?.todayBulkSales ?? 0),
      delta: `${dashboard?.todayBulkCount ?? 0} invoices`,
      up: true,
      icon: Layers,
      tint: "info",
      subText: "Wholesale piece billing",
      sparkSeed: 5,
    },
    {
      label: "Total Stock Value",
      value: isLoading
        ? "..."
        : dashboard?.totalStockValue !== null && dashboard?.totalStockValue !== undefined
          ? formatCurrency(dashboard.totalStockValue)
          : `${dashboard?.totalProducts ?? 0} SKUs`,
      delta: `${dashboard?.lowStockCount ?? 0} low stock`,
      up: (dashboard?.lowStockCount ?? 0) === 0,
      icon: Package,
      tint: "violet",
      subText: `${dashboard?.totalProducts ?? 0} active products`,
      sparkSeed: 4,
    },
    {
      label: "Customer Baki (Due)",
      value: isLoading ? "..." : formatCurrency(dashboard?.customerBakiTotal ?? 0),
      delta: `Collected today ${formatCurrency(dashboard?.todayBakiCollected ?? 0)}`,
      up: true,
      icon: Wallet,
      tint: "warning",
      subText: "Open customer receivables",
      sparkSeed: 3,
    },
    {
      label: "Supplier Payables",
      value: isLoading ? "..." : formatCurrency(dashboard?.supplierPayableTotal ?? 0),
      delta: `Paid today ${formatCurrency(dashboard?.todaySupplierPaid ?? 0)}`,
      up: false,
      icon: Receipt,
      tint: "rose",
      subText: "Open stock-in payables",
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

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Top Context Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border/60 rounded-2xl p-3 px-4 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-foreground">
              Hisab Khata Live Workspace — Inventory, Dual-Mode POS, Baki &amp; Profit Analytics
            </div>
            <div className="text-[11px] text-muted-foreground font-medium">
              Signed in as <span className="font-bold text-foreground">{user?.name}</span> (
              {user?.roleCode}) · {user?.permissions.length ?? 0} active permissions
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasPermission("sales:create") && (
            <Link
              href="/pos"
              className="h-8 px-3.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs flex items-center gap-1.5 hover:bg-primary/90 transition-colors"
            >
              <ShoppingBag className="size-3.5" />
              Quick POS Sale
            </Link>
          )}
          {hasPermission("reports:view_profit") && (
            <Link
              href="/reports"
              className="h-8 px-3.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <BarChart3 className="size-3.5" />
              Profit Report
            </Link>
          )}
          {hasPermission("users:read") && (
            <Link
              href="/admin/users"
              className="h-8 px-3.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <Users className="size-3.5" />
              Users
            </Link>
          )}
          {hasPermission("audit:read") && (
            <Link
              href="/admin/audit-logs"
              className="h-8 px-3.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <FileSearch className="size-3.5" />
              Audit Logs
            </Link>
          )}
        </div>
      </div>

      {/* 6-Column Live KPI Cards */}
      <KpiStatGrid items={overviewKpis} />

      {/* Live Operations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Sales */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold tracking-tight text-foreground">
              Recent Sales Invoices
            </h2>
            {hasPermission("sales:read") && (
              <Link
                href="/sales"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                View all <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>

          {!dashboard?.recentSales?.length ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No sales invoices recorded yet. Create one from Quick POS Sale.
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              {dashboard.recentSales.map((sale) => (
                <button
                  key={sale.id}
                  type="button"
                  onClick={() => setSelectedSaleId(sale.id)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-muted/40 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {sale.invoiceNo}
                      </span>
                      <Badge variant={sale.defaultSaleMode === "BULK" ? "info" : "neutral"}>
                        {sale.defaultSaleMode === "BULK" ? "Wholesale" : "Single"}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {sale.customerName} • {formatDateTime(sale.createdAt)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-xs font-bold text-foreground">
                      {formatCurrency(sale.totalAmount)}
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        Number(sale.dueAmount) > 0 ? "text-destructive" : "text-success"
                      }`}
                    >
                      {Number(sale.dueAmount) > 0
                        ? `Due ${formatCurrency(sale.dueAmount)}`
                        : "Paid"}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Alerts & Quick Shortcuts */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-tight text-foreground">
                <AlertTriangle className="size-4 text-warning" />
                Low Stock Alerts ({dashboard?.lowStockCount ?? 0})
              </h2>
              {hasPermission("purchases:create") && (
                <Link
                  href="/purchases/new"
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  Stock In <ArrowRight className="size-3.5" />
                </Link>
              )}
            </div>

            {!dashboard?.lowStockProducts?.length ? (
              <div className="py-4 text-center text-xs text-muted-foreground">
                All active products are above their reorder threshold.
              </div>
            ) : (
              <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                {dashboard.lowStockProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-foreground">{p.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">{p.sku}</div>
                    </div>
                    <Badge variant="warning">
                      {Number(p.currentStock)} / {Number(p.reorderLevel)} {p.unitLabel}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-2">
            <h2 className="text-sm font-extrabold tracking-tight text-foreground">
              Quick Workflows
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {hasPermission("sales:create") && (
                <Link
                  href="/pos"
                  className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all text-xs font-bold"
                >
                  <span>New POS Sale</span>
                  <ArrowRight className="size-3.5 text-primary" />
                </Link>
              )}
              {hasPermission("purchases:create") && (
                <Link
                  href="/purchases/new"
                  className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all text-xs font-bold"
                >
                  <span>Multi-Item Stock-In</span>
                  <ArrowRight className="size-3.5 text-primary" />
                </Link>
              )}
              {hasPermission("payments:read") && (
                <Link
                  href="/payments"
                  className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all text-xs font-bold"
                >
                  <span>Baki &amp; Supplier Payments</span>
                  <ArrowRight className="size-3.5 text-primary" />
                </Link>
              )}
              {hasPermission("products:read") && (
                <Link
                  href="/products"
                  className="flex items-center justify-between p-3 rounded-xl border border-border/70 hover:border-primary/40 hover:bg-muted/40 transition-all text-xs font-bold"
                >
                  <span>Product Catalog</span>
                  <ArrowRight className="size-3.5 text-primary" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      <SaleInvoiceModal
        saleId={selectedSaleId}
        onClose={() => setSelectedSaleId(null)}
      />
    </div>
  );
}
