"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  DollarSign,
  RotateCcw,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Select } from "@/components/ui/FormField";
import { DatePicker } from "@/components/shared/DatePicker";
import { KpiStatGrid, type KpiStatItem } from "@/components/shared/KpiStatGrid";
import { PageHeader } from "@/components/shared/PageHeader";
import { SaleInvoiceModal } from "@/features/sales/SaleInvoiceModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { reportsService } from "@/services";
import type { SaleMode } from "@/types/api";

export default function ReportsPage() {
  const { hasPermission } = useAuth();
  const canViewProfit = hasPermission("reports:view_profit");

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [saleMode, setSaleMode] = useState<SaleMode | "">("");
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

  const { data: report, isLoading } = useQuery({
    queryKey: ["profit-variance-report", fromDate, toDate, saleMode],
    queryFn: () =>
      reportsService.getProfitVariance({
        from: fromDate || undefined,
        to: toDate || undefined,
        saleMode,
      }),
    enabled: canViewProfit,
  });

  if (!canViewProfit) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Profit & Price Variance"
          subtitle="Gross margin, Single vs. Wholesale split, and manual unit price override analytics."
          icon={BarChart3}
        />
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Only Owner &amp; Manager roles with `reports:view_profit` can view cost, gross profit, and margin reports.
          </CardContent>
        </Card>
      </div>
    );
  }

  const summary = report?.summary;
  const kpiItems: KpiStatItem[] = summary
    ? [
        {
          label: "Total Revenue",
          value: formatCurrency(summary.totalRevenue),
          delta: `Disc ${formatCurrency(summary.totalDiscount)}`,
          up: true,
          subText: "Completed invoices",
          icon: DollarSign,
          tint: "primary",
        },
        {
          label: "Gross Profit",
          value: formatCurrency(summary.grossProfit),
          delta: `${summary.grossMarginPct.toFixed(1)}% margin`,
          up: Number(summary.grossProfit) >= 0,
          subText: `COGS ${formatCurrency(summary.totalCostOfGoods)}`,
          icon: TrendingUp,
          tint: Number(summary.grossProfit) >= 0 ? "success" : "rose",
        },
        {
          label: "Single vs. Wholesale",
          value: `${summary.singleCount} / ${summary.bulkCount}`,
          delta: "Invoices",
          up: true,
          subText: `${formatCurrency(summary.singleRevenue)} / ${formatCurrency(summary.bulkRevenue)}`,
          icon: BarChart3,
          tint: "info",
        },
        {
          label: "Price Overrides",
          value: String(summary.belowSuggestedCount),
          delta: `${summary.belowCostCount} below cost`,
          up: summary.belowCostCount === 0,
          subText: "Sold below suggested rate",
          icon: AlertTriangle,
          tint: summary.belowCostCount > 0 ? "rose" : "warning",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profit & Price Variance"
        subtitle="Revenue, COGS, gross margin, Single vs. Wholesale split, and manual unit price audit."
        icon={BarChart3}
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 bg-card p-4">
        <div className="w-44">
          <DatePicker value={fromDate} onChange={setFromDate} placeholder="From date" />
        </div>
        <div className="w-44">
          <DatePicker value={toDate} onChange={setToDate} placeholder="To date" />
        </div>
        <div className="w-44">
          <Select
            value={saleMode}
            onChange={(e) => setSaleMode(e.target.value as SaleMode | "")}
          >
            <option value="">All Sale Modes</option>
            <option value="SINGLE">Single (Retail)</option>
            <option value="BULK">Wholesale (Bulk)</option>
          </Select>
        </div>
        {(fromDate || toDate || saleMode) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFromDate("");
              setToDate("");
              setSaleMode("");
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </Button>
        )}
      </div>

      {isLoading || !report ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Loading profit &amp; price variance analytics...
          </CardContent>
        </Card>
      ) : (
        <>
          <KpiStatGrid items={kpiItems} />

          {/* Manual Price Variance Audit */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-warning" />
                Manual Price Variance Audit ({report.variances.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {report.variances.length === 0 ? (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  No manual unit price overrides recorded in the selected date range.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border/70">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border/70 bg-muted/40 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3.5 py-2.5">Invoice</th>
                        <th className="px-3.5 py-2.5">Product</th>
                        <th className="px-3.5 py-2.5">Mode</th>
                        <th className="px-3.5 py-2.5 text-right">Qty</th>
                        <th className="px-3.5 py-2.5 text-right">Suggested</th>
                        <th className="px-3.5 py-2.5 text-right">Sold At</th>
                        <th className="px-3.5 py-2.5 text-right">Cost</th>
                        <th className="px-3.5 py-2.5 text-right">Variance / Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {report.variances.map((v) => (
                        <tr key={v.id}>
                          <td className="px-3.5 py-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedSaleId(v.saleId)}
                              className="font-mono text-xs font-semibold text-primary hover:underline"
                            >
                              {v.invoiceNo}
                            </button>
                            <div className="text-[11px] text-muted-foreground">
                              {formatDateTime(v.soldAt)} • {v.cashierName || "Staff"}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium">{v.productName}</div>
                            <div className="text-xs text-muted-foreground">{v.productSku}</div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge variant={v.saleMode === "BULK" ? "info" : "neutral"}>
                              {v.saleMode === "BULK" ? "Wholesale" : "Single"}
                            </Badge>
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-xs">
                            {Number(v.qty)} {v.unitLabel}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-xs text-muted-foreground">
                            {formatCurrency(v.suggestedPrice)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-xs font-semibold">
                            {formatCurrency(v.soldPrice)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-xs text-muted-foreground">
                            {formatCurrency(v.unitCost)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-xs">
                            <span
                              className={
                                v.isBelowCost
                                  ? "font-bold text-destructive"
                                  : Number(v.variancePerUnit) < 0
                                    ? "font-semibold text-warning"
                                    : "font-semibold text-success"
                              }
                            >
                              {Number(v.variancePerUnit) >= 0 ? "+" : ""}
                              {formatCurrency(v.variancePerUnit)}
                            </span>
                            {v.isBelowCost && (
                              <div className="text-[10px] font-semibold text-destructive">
                                Below Cost
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Staff / Cashier Collections */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-primary" />
                Staff &amp; Cashier Collections ({report.staffCollections.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {report.staffCollections.length === 0 ? (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  No staff billing activity recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border/70">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border/70 bg-muted/40 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3.5 py-2.5">Staff Member</th>
                        <th className="px-3.5 py-2.5 text-right">Invoices</th>
                        <th className="px-3.5 py-2.5 text-right">Total Billed</th>
                        <th className="px-3.5 py-2.5 text-right">POS Collected</th>
                        <th className="px-3.5 py-2.5 text-right">Baki Given</th>
                        <th className="px-3.5 py-2.5 text-right">Baki Receipts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {report.staffCollections.map((s) => (
                        <tr key={s.userId}>
                          <td className="px-3.5 py-2.5 font-medium text-foreground">
                            {s.staffName}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-xs">
                            {s.salesCount}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold">
                            {formatCurrency(s.totalBilled)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-success">
                            {formatCurrency(s.posCollected)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-destructive">
                            {formatCurrency(s.bakiGiven)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-xs">
                            {formatCurrency(s.totalReceiptsCollected)} ({s.receiptCount})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <SaleInvoiceModal
        saleId={selectedSaleId}
        onClose={() => setSelectedSaleId(null)}
      />
    </div>
  );
}
