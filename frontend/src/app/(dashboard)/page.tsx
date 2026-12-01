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
  PackageCheck,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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

  const totalTodayInvoices =
    (dashboard?.todaySingleCount ?? 0) + (dashboard?.todayBulkCount ?? 0);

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
    dashboard?.todayGrossProfit !== null && dashboard?.todayGrossProfit !== undefined
      ? {
          label: "Today Gross Profit",
          value: isLoading ? "..." : formatCurrency(dashboard.todayGrossProfit),
          delta: `${totalTodayInvoices} bills today`,
          up: Number(dashboard.todayGrossProfit) >= 0,
          icon: TrendingUp,
          tint: "success",
          subText: "Sales revenue minus COGS",
          sparkSeed: 8,
        }
      : {
          label: "Today Total Bills",
          value: isLoading ? "..." : String(totalTodayInvoices),
          delta: "POS active",
          up: true,
          icon: TrendingUp,
          tint: "success",
          subText: "Single + Wholesale bills",
          sparkSeed: 8,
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
  ];

  const chartData = (dashboard?.salesTrend7d ?? []).map((d) => ({
    ...d,
    label: d.date.slice(5),
  }));

  return (
    <div className="space-y-4">
      {/* Top Context Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border/60 rounded-2xl p-3 px-4 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-foreground">
              Hisab Khata Live Workspace — Inventory, POS, Baki &amp; Profit Analytics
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
          {hasPermission("purchases:create") && (
            <Link
              href="/purchases/new"
              className="h-8 px-3.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <PackageCheck className="size-3.5" />
              Stock In
            </Link>
          )}
          {hasPermission("reports:view_profit") && (
            <Link
              href="/reports"
              className="h-8 px-3.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <BarChart3 className="size-3.5" />
              Reports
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
              Audit
            </Link>
          )}
        </div>
      </div>

      {/* 6-Column Live Business KPI Cards */}
      <KpiStatGrid items={overviewKpis} />

      {/* Row 2: 7-Day Single vs Wholesale Chart + Top Selling Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-foreground">
                7-Day Sales Trend (Single vs. Wholesale)
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Daily retail vs. bulk revenue over the last 7 days
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-primary inline-block" /> Single
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-amber-500 inline-block" /> Wholesale
              </span>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0))}
                  contentStyle={{
                    borderRadius: "0.75rem",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--card)",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="singleSales" name="Single" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="bulkSales" name="Wholesale" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Selling Products */}
        <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-foreground">
                Top Selling Products (30 Days)
              </h2>
              <p className="text-[11px] text-muted-foreground">Best performers by revenue</p>
            </div>
            {hasPermission("products:read") && (
              <Link
                href="/products"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                Catalog <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>

          {!dashboard?.topProducts?.length ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No product sales recorded in the last 30 days.
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              {dashboard.topProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground truncate">{p.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {p.sku} · {Number(p.qtySold)} {p.unitLabel} sold
                    </div>
                  </div>
                  <div className="font-mono font-bold text-primary shrink-0">
                    {formatCurrency(p.revenue)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Recent Sales + Recent Stock-Ins */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
              No sales invoices recorded yet.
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
                    <div className="text-[11px] text-muted-foreground">
                      {sale.customerName} · {formatDateTime(sale.createdAt)}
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

        <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold tracking-tight text-foreground">
              Recent Stock-In Receives
            </h2>
            {hasPermission("purchases:read") && (
              <Link
                href="/purchases"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                View all <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>

          {!dashboard?.recentPurchases?.length ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No stock-in receives recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              {dashboard.recentPurchases.map((pur) => (
                <Link
                  key={pur.id}
                  href="/purchases"
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-muted/40 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {pur.purchaseNo}
                      </span>
                      <Badge
                        variant={
                          pur.paymentStatus === "PAID"
                            ? "success"
                            : pur.paymentStatus === "PARTIAL"
                              ? "warning"
                              : "destructive"
                        }
                      >
                        {pur.paymentStatus}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {pur.supplierName} · {pur.purchaseDate}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-xs font-bold text-foreground">
                      {formatCurrency(pur.totalAmount)}
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        Number(pur.dueAmount) > 0 ? "text-destructive" : "text-success"
                      }`}
                    >
                      {Number(pur.dueAmount) > 0
                        ? `Due ${formatCurrency(pur.dueAmount)}`
                        : "Settled"}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Top Customer Baki + Top Supplier Payables + Low Stock & Quick Workflows */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Customer Baki */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold tracking-tight text-foreground">
              Top Customer Baki Dues
            </h2>
            {hasPermission("customers:read") && (
              <Link
                href="/customers"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                Khata <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>

          {!dashboard?.topCustomerDues?.length ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No open customer Baki dues.
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              {dashboard.topCustomerDues.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between px-3.5 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-foreground">{c.name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {c.phone || "No phone"} · {c.customerType}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-destructive">
                    {formatCurrency(c.currentDue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Supplier Payables */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold tracking-tight text-foreground">
              Supplier Payables Due
            </h2>
            {hasPermission("suppliers:read") && (
              <Link
                href="/suppliers"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                Payables <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>

          {!dashboard?.topSupplierPayables?.length ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              All supplier accounts are settled.
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              {dashboard.topSupplierPayables.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between px-3.5 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-foreground">{s.name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {s.companyName || "Direct Supplier"}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-destructive">
                    {formatCurrency(s.currentPayable)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Alerts & Quick Workflows */}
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
            <div className="py-6 text-center text-xs text-muted-foreground">
              All active products are above reorder threshold.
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
                    <div className="font-mono text-[10px] text-muted-foreground">{p.sku}</div>
                  </div>
                  <Badge variant="warning">
                    {Number(p.currentStock)} / {Number(p.reorderLevel)} {p.unitLabel}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <SaleInvoiceModal
        saleId={selectedSaleId}
        onClose={() => setSelectedSaleId(null)}
      />
    </div>
  );
}
