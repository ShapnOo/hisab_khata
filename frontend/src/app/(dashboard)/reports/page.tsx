"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  FileDown,
  Printer,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Select } from "@/components/ui/FormField";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { DatePicker } from "@/components/shared/DatePicker";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { CustomerReceiptModal } from "@/features/customers/CustomerReceiptModal";
import { PurchaseDetailModal } from "@/features/purchases/PurchaseDetailModal";
import { SaleInvoiceModal } from "@/features/sales/SaleInvoiceModal";
import { ProfitPaymentDetailModal } from "@/features/suppliers/ProfitPaymentDetailModal";
import { VoucherDetailModal } from "@/features/suppliers/VoucherDetailModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateTime, printDocument } from "@/lib/utils";
import { reportsService, suppliersService } from "@/services";
import { customersService } from "@/services/customers.service";
import type { SaleMode } from "@/types/api";

type ReportTab =
  | "pnl"
  | "bill_pnl"
  | "sales"
  | "purchases"
  | "customer_baki"
  | "customer_statement"
  | "supplier_payables"
  | "supplier_statement"
  | "landed_cost_payments"
  | "profit_payments"
  | "stock"
  | "variance";

const TABS: Array<{ id: ReportTab; label: string; title: string }> = [
  { id: "pnl", label: "Profit / Loss", title: "Profit & Loss Statement" },
  { id: "bill_pnl", label: "Bill-Wise P&L", title: "Bill-Wise Profit & Loss Report" },
  { id: "sales", label: "Sale Report", title: "Sales Register Report" },
  { id: "purchases", label: "Purchase Report", title: "Purchase (Stock-In) Report" },
  { id: "customer_baki", label: "Customer Baki", title: "Customer Baki Receivables Report" },
  {
    id: "customer_statement",
    label: "Customer-Wise",
    title: "Customer-Wise Payment & Due Statement",
  },
  { id: "supplier_payables", label: "Supplier Payables", title: "Supplier Payables Report" },
  {
    id: "supplier_statement",
    label: "Supplier-Wise",
    title: "Supplier-Wise Payment & Payable Statement",
  },
  {
    id: "landed_cost_payments",
    label: "Landed Cost Payment",
    title: "Supplier Landed Cost & Payment Report",
  },
  {
    id: "profit_payments",
    label: "Profit Payment",
    title: "Multi-Challan Profit Payment Report",
  },
  { id: "stock", label: "Stock Valuation", title: "Inventory Stock Valuation Report" },
  { id: "variance", label: "Price Variance & Staff", title: "Price Variance & Staff Collections" },
];

export default function ReportsPage() {
  const { hasPermission } = useAuth();
  const canViewProfit = hasPermission("reports:view_profit");

  const [activeTab, setActiveTab] = useState<ReportTab>("pnl");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [saleMode, setSaleMode] = useState<SaleMode | "">("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [supplierSearch, setSupplierSearch] = useState("");
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);
  const [selectedVoucherId, setSelectedVoucherId] = useState<string | null>(null);
  const [selectedProfitPaymentId, setSelectedProfitPaymentId] = useState<string | null>(null);

  const profitQuery = useQuery({
    queryKey: ["profit-variance-report", fromDate, toDate, saleMode],
    queryFn: () =>
      reportsService.getProfitVariance({
        from: fromDate || undefined,
        to: toDate || undefined,
        saleMode,
      }),
    enabled: canViewProfit && (activeTab === "pnl" || activeTab === "variance"),
  });

  const businessQuery = useQuery({
    queryKey: ["business-reports", fromDate, toDate, saleMode],
    queryFn: () =>
      reportsService.getBusinessReports({
        from: fromDate || undefined,
        to: toDate || undefined,
        saleMode,
      }),
    enabled:
      canViewProfit &&
      activeTab !== "variance" &&
      activeTab !== "customer_statement" &&
      activeTab !== "supplier_statement" &&
      activeTab !== "landed_cost_payments" &&
      activeTab !== "profit_payments",
  });

  const customersQuery = useQuery({
    queryKey: ["report-customers-list", customerSearch],
    queryFn: () =>
      customersService.list({
        limit: 100,
        search: customerSearch.trim() || undefined,
      }),
    enabled: canViewProfit && activeTab === "customer_statement",
  });

  const customerStatementQuery = useQuery({
    queryKey: ["customer-statement-report", selectedCustomerId, fromDate, toDate, saleMode],
    queryFn: () =>
      reportsService.getCustomerStatement({
        customerId: selectedCustomerId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        saleMode,
      }),
    enabled: canViewProfit && activeTab === "customer_statement",
  });

  const isSupplierTab =
    activeTab === "supplier_statement" ||
    activeTab === "landed_cost_payments" ||
    activeTab === "profit_payments";

  const suppliersQuery = useQuery({
    queryKey: ["report-suppliers-list", supplierSearch],
    queryFn: () =>
      suppliersService.list({
        limit: 100,
        search: supplierSearch.trim() || undefined,
      }),
    enabled: canViewProfit && isSupplierTab,
  });

  const supplierStatementQuery = useQuery({
    queryKey: ["supplier-statement-report", selectedSupplierId, fromDate, toDate],
    queryFn: () =>
      reportsService.getSupplierStatement({
        supplierId: selectedSupplierId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
    enabled: canViewProfit && activeTab === "supplier_statement",
  });

  const landedCostQuery = useQuery({
    queryKey: ["landed-cost-payments-report", selectedSupplierId, fromDate, toDate],
    queryFn: () =>
      reportsService.getLandedCostPaymentsReport({
        supplierId: selectedSupplierId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
    enabled: canViewProfit && activeTab === "landed_cost_payments",
  });

  const profitPaymentsReportQuery = useQuery({
    queryKey: ["profit-payments-report", selectedSupplierId, fromDate, toDate],
    queryFn: () =>
      reportsService.getProfitPaymentsReport({
        supplierId: selectedSupplierId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
    enabled: canViewProfit && activeTab === "profit_payments",
  });

  const activeTabMeta = TABS.find((t) => t.id === activeTab)!;

  const customerOptions = useMemo(
    () =>
      (customersQuery.data?.data ?? []).map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: c.phone ?? c.customerType,
        badge: Number(c.currentDue) > 0 ? `Due ${formatCurrency(c.currentDue)}` : undefined,
      })),
    [customersQuery.data],
  );
  const selectedCustomerName = useMemo(
    () => customerOptions.find((c) => c.value === selectedCustomerId)?.label,
    [customerOptions, selectedCustomerId],
  );
  const supplierOptions = useMemo(
    () =>
      (suppliersQuery.data?.data ?? []).map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: [s.companyName, s.phone].filter(Boolean).join(" · ") || undefined,
        badge: Number(s.currentPayable) > 0 ? `Due ${formatCurrency(s.currentPayable)}` : undefined,
      })),
    [suppliersQuery.data],
  );
  const selectedSupplierName = useMemo(
    () => supplierOptions.find((s) => s.value === selectedSupplierId)?.label,
    [supplierOptions, selectedSupplierId],
  );

  const totals = useMemo(() => {
    const b = businessQuery.data;
    if (!b) return null;
    const sumField = <T,>(rows: T[], getter: (r: T) => string | number) =>
      rows.reduce((acc, r) => acc + Number(getter(r) || 0), 0);

    return {
      prodRev: sumField(b.productProfitRows, (r) => r.revenue),
      prodCogs: sumField(b.productProfitRows, (r) => r.costOfGoods),
      prodProfit: sumField(b.productProfitRows, (r) => r.profit),
      billTotal: sumField(b.billWiseProfitRows, (r) => r.totalAmount),
      billCogs: sumField(b.billWiseProfitRows, (r) => r.costOfGoods),
      billProfit: sumField(b.billWiseProfitRows, (r) => r.profit),
      billPaid: sumField(b.billWiseProfitRows, (r) => r.paidAmount),
      billDue: sumField(b.billWiseProfitRows, (r) => r.dueAmount),
      billDisc: sumField(b.billWiseProfitRows, (r) => r.discountAmount),
      purTotal: sumField(b.purchaseRows, (r) => r.totalAmount),
      purOther: sumField(b.purchaseRows, (r) => r.otherCostAmount),
      purLanded: sumField(b.purchaseRows, (r) => r.landedTotal),
      purPaid: sumField(b.purchaseRows, (r) => r.paidAmount),
      purDue: sumField(b.purchaseRows, (r) => r.dueAmount),
      custDue: sumField(b.customerDueRows, (r) => r.currentDue),
      supPayable: sumField(b.supplierPayableRows, (r) => r.currentPayable),
      stockVal: sumField(b.stockValuationRows, (r) => r.stockValue),
      retailVal: sumField(b.stockValuationRows, (r) => r.retailValue),
    };
  }, [businessQuery.data]);

  if (!canViewProfit) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Business Reports"
          subtitle="Profit & Loss, Bill-Wise P&L, Sales, Purchases, Baki, and Stock Valuation."
          icon={BarChart3}
        />
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Only Owner &amp; Manager roles with `reports:view_profit` can access financial reports.
          </CardContent>
        </Card>
      </div>
    );
  }

  const isLoading =
    profitQuery.isLoading ||
    businessQuery.isLoading ||
    customerStatementQuery.isLoading ||
    supplierStatementQuery.isLoading;
  const pv = profitQuery.data;
  const biz = businessQuery.data;
  const custStmt = customerStatementQuery.data;
  const supStmt = supplierStatementQuery.data;
  const landedCostRpt = landedCostQuery.data;
  const profitPayRpt = profitPaymentsReportQuery.data;
  const needsProfit = activeTab === "pnl" || activeTab === "variance";
  const needsBusiness =
    activeTab !== "variance" &&
    activeTab !== "customer_statement" &&
    activeTab !== "supplier_statement" &&
    activeTab !== "landed_cost_payments" &&
    activeTab !== "profit_payments";
  const needsCustomerStmt = activeTab === "customer_statement";
  const needsSupplierStmt = activeTab === "supplier_statement";
  const needsLandedCost = activeTab === "landed_cost_payments";
  const needsProfitPay = activeTab === "profit_payments";
  const isTabReady =
    (!needsProfit || Boolean(pv)) &&
    (!needsBusiness || Boolean(biz && totals)) &&
    (!needsCustomerStmt || Boolean(custStmt)) &&
    (!needsSupplierStmt || Boolean(supStmt)) &&
    (!needsLandedCost || Boolean(landedCostRpt)) &&
    (!needsProfitPay || Boolean(profitPayRpt));

  const filterLabel = [
    activeTab === "customer_statement" && selectedCustomerName
      ? `Customer: ${selectedCustomerName}`
      : activeTab === "customer_statement"
        ? "Customer: All Customers"
        : null,
    isSupplierTab && selectedSupplierName
      ? `Supplier: ${selectedSupplierName}`
      : isSupplierTab
        ? "Supplier: All Suppliers"
        : null,
    fromDate ? `From: ${fromDate}` : "All Time",
    toDate ? `To: ${toDate}` : null,
    !isSupplierTab
      ? saleMode
        ? `Mode: ${saleMode === "BULK" ? "Wholesale" : "Single"}`
        : "Mode: All"
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-4">
      <div className="no-print space-y-3">
        <PageHeader
          title="Business Reports"
          subtitle="Minimal, table-based financial & inventory statements with A4 Print and Save PDF."
          icon={BarChart3}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  printDocument(
                    `Hisab-Khata-${activeTabMeta.title}${
                      activeTab === "customer_statement" && selectedCustomerName
                        ? `-${selectedCustomerName}`
                        : ""
                    }`.replace(/[^a-zA-Z0-9]+/g, "-"),
                  )
                }
              >
                <FileDown className="size-4" />
                Save PDF
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  printDocument(
                    `Hisab-Khata-${activeTabMeta.title}${
                      activeTab === "customer_statement" && selectedCustomerName
                        ? `-${selectedCustomerName}`
                        : ""
                    }`.replace(/[^a-zA-Z0-9]+/g, "-"),
                  )
                }
              >
                <Printer className="size-4" />
                Print Report
              </Button>
            </div>
          }
        />

        {/* Report Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3">
          {TABS.map((tab) => (
            <Button
              key={tab.id}
              size="xs"
              variant={activeTab === tab.id ? "primary" : "outline"}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border/70 bg-card px-3.5 py-2.5">
          {activeTab === "customer_statement" && (
            <div className="w-64">
              <SearchableSelect
                options={customerOptions}
                value={selectedCustomerId}
                onChange={setSelectedCustomerId}
                onSearchChange={setCustomerSearch}
                placeholder="All Customers (Summary)"
                searchPlaceholder="Search customer name or phone..."
                ariaLabel="Filter by customer"
              />
            </div>
          )}
          {isSupplierTab && (
            <div className="w-64">
              <SearchableSelect
                options={supplierOptions}
                value={selectedSupplierId}
                onChange={setSelectedSupplierId}
                onSearchChange={setSupplierSearch}
                placeholder="All Suppliers (Summary)"
                searchPlaceholder="Search supplier name or phone..."
                ariaLabel="Filter by supplier"
              />
            </div>
          )}
          <div className="w-40">
            <DatePicker value={fromDate} onChange={setFromDate} placeholder="From date" />
          </div>
          <div className="w-40">
            <DatePicker value={toDate} onChange={setToDate} placeholder="To date" />
          </div>
          {!isSupplierTab && (
            <div className="w-40">
              <Select
                value={saleMode}
                onChange={(e) => setSaleMode(e.target.value as SaleMode | "")}
              >
                <option value="">All Modes</option>
                <option value="SINGLE">Single Retail</option>
                <option value="BULK">Wholesale</option>
              </Select>
            </div>
          )}
          {(fromDate || toDate || saleMode || selectedCustomerId || selectedSupplierId) && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setFromDate("");
                setToDate("");
                setSaleMode("");
                setSelectedCustomerId("");
                setSelectedSupplierId("");
              }}
            >
              <RotateCcw className="size-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Printable Minimal Report Sheet */}
      <div className="printable-report rounded-xl border border-border/70 bg-white p-5 sm:p-7 text-slate-900 shadow-2xs space-y-5">
        {/* Report Paper Header */}
        <div className="flex flex-col sm:flex-row print:flex-row sm:items-end print:items-end justify-between gap-3 border-b border-slate-300 pb-3.5">
          <div className="space-y-1">
            <BrandLogo size="sm" />
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 pt-1">
              {activeTabMeta.title}
            </h2>
            <p className="text-[11px] text-slate-500">{filterLabel}</p>
          </div>
          <div className="text-[11px] text-slate-500 sm:text-right print:text-right">
            <div>Generated: {new Date().toLocaleString()}</div>
          </div>
        </div>

        {isLoading || !isTabReady ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Loading report data...
          </div>
        ) : (
          <>
            {/* 1. PROFIT / LOSS TAB */}
            {activeTab === "pnl" && pv && biz && totals && (
              <div className="space-y-5">
                {/* Minimal P&L Summary Table */}
                <div className="grid grid-cols-2 sm:grid-cols-7 print:grid-cols-7 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Total Revenue
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-extrabold text-slate-900">
                      {formatCurrency(pv.summary.totalRevenue)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      COGS
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-slate-700">
                      {formatCurrency(pv.summary.totalCostOfGoods)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Gross Profit
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-sm font-bold ${
                        Number(pv.summary.grossProfit) >= 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {formatCurrency(pv.summary.grossProfit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Purchase Other Cost
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-amber-700">
                      -{formatCurrency(biz.totalPurchaseOtherCost)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Operating Exp.
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-amber-700">
                      -{formatCurrency(biz.totalOperatingExpenses ?? 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Net Profit / Loss
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-sm font-black ${
                        Number(pv.summary.grossProfit) -
                          Number(biz.totalPurchaseOtherCost) -
                          Number(biz.totalOperatingExpenses ?? 0) >=
                        0
                          ? "text-emerald-700"
                          : "text-red-600"
                      }`}
                    >
                      {formatCurrency(
                        Number(pv.summary.grossProfit) -
                          Number(biz.totalPurchaseOtherCost) -
                          Number(biz.totalOperatingExpenses ?? 0)
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Gross Margin
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-extrabold text-slate-900">
                      {Number(pv.summary.grossMarginPct ?? 0).toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* Product-wise Profit/Loss Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-2 px-2.5">Product</th>
                        <th className="py-2 px-2.5">SKU</th>
                        <th className="py-2 px-2.5 text-right">Qty Sold</th>
                        <th className="py-2 px-2.5 text-right">Revenue</th>
                        <th className="py-2 px-2.5 text-right">COGS</th>
                        <th className="py-2 px-2.5 text-right">Profit / Loss</th>
                        <th className="py-2 px-2.5 text-right">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {biz.productProfitRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500">
                            No sales found in selected range.
                          </td>
                        </tr>
                      ) : (
                        biz.productProfitRows.map((r) => (
                          <tr key={r.productId}>
                            <td className="py-2 px-2.5 font-medium text-slate-900">
                              {r.productName}
                            </td>
                            <td className="py-2 px-2.5 font-mono text-slate-500">{r.productSku}</td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {Number(r.qtySold)} {r.unitLabel}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {formatCurrency(r.revenue)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                              {formatCurrency(r.costOfGoods)}
                            </td>
                            <td
                              className={`py-2 px-2.5 text-right font-mono font-bold ${
                                Number(r.profit) >= 0 ? "text-emerald-700" : "text-red-600"
                              }`}
                            >
                              {formatCurrency(r.profit)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {Number(r.marginPct).toFixed(1)}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {biz.productProfitRows.length > 0 && (
                      <tfoot>
                        <tr className="border-t-2 border-slate-300 bg-slate-50/80 font-bold text-slate-900">
                          <td colSpan={3} className="py-2 px-2.5">
                            Total ({biz.productProfitRows.length} products)
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono">
                            {formatCurrency(totals.prodRev)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono">
                            {formatCurrency(totals.prodCogs)}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right font-mono ${
                              totals.prodProfit >= 0 ? "text-emerald-700" : "text-red-600"
                            }`}
                          >
                            {formatCurrency(totals.prodProfit)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono">
                            {totals.prodRev > 0
                              ? `${((totals.prodProfit / totals.prodRev) * 100).toFixed(1)}%`
                              : "0.0%"}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            )}

            {/* 2. BILL-WISE PROFIT / LOSS TAB */}
            {activeTab === "bill_pnl" && biz && totals && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-2.5">Invoice</th>
                      <th className="py-2 px-2.5">Date</th>
                      <th className="py-2 px-2.5">Customer</th>
                      <th className="py-2 px-2.5">Mode</th>
                      <th className="py-2 px-2.5 text-right">Net Total</th>
                      <th className="py-2 px-2.5 text-right">COGS</th>
                      <th className="py-2 px-2.5 text-right">Profit / Loss</th>
                      <th className="py-2 px-2.5 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {biz.billWiseProfitRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500">
                          No invoices found.
                        </td>
                      </tr>
                    ) : (
                      biz.billWiseProfitRows.map((b) => (
                        <tr key={b.saleId}>
                          <td className="py-2 px-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedSaleId(b.saleId)}
                              className="font-mono font-semibold text-blue-700 hover:underline"
                            >
                              {b.invoiceNo}
                            </button>
                          </td>
                          <td className="py-2 px-2.5 text-slate-600">{formatDateTime(b.soldAt)}</td>
                          <td className="py-2 px-2.5 font-medium text-slate-900">
                            {b.customerName}
                          </td>
                          <td className="py-2 px-2.5">
                            {b.defaultSaleMode === "BULK" ? "Wholesale" : "Single"}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono">
                            {formatCurrency(b.totalAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                            {formatCurrency(b.costOfGoods)}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right font-mono font-bold ${
                              Number(b.profit) >= 0 ? "text-emerald-700" : "text-red-600"
                            }`}
                          >
                            {formatCurrency(b.profit)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono">
                            {Number(b.marginPct).toFixed(1)}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {biz.billWiseProfitRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50/80 font-bold text-slate-900">
                        <td colSpan={4} className="py-2 px-2.5">
                          Total ({biz.billWiseProfitRows.length} bills)
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {formatCurrency(totals.billTotal)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {formatCurrency(totals.billCogs)}
                        </td>
                        <td
                          className={`py-2 px-2.5 text-right font-mono ${
                            totals.billProfit >= 0 ? "text-emerald-700" : "text-red-600"
                          }`}
                        >
                          {formatCurrency(totals.billProfit)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {totals.billTotal > 0
                            ? `${((totals.billProfit / totals.billTotal) * 100).toFixed(1)}%`
                            : "0.0%"}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}

            {/* 3. SALE REPORT TAB */}
            {activeTab === "sales" && biz && totals && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-2.5">Invoice</th>
                      <th className="py-2 px-2.5">Date</th>
                      <th className="py-2 px-2.5">Customer</th>
                      <th className="py-2 px-2.5">Mode</th>
                      <th className="py-2 px-2.5 text-right">Items</th>
                      <th className="py-2 px-2.5 text-right">Discount</th>
                      <th className="py-2 px-2.5 text-right">Net Total</th>
                      <th className="py-2 px-2.5 text-right">Paid</th>
                      <th className="py-2 px-2.5 text-right">Due</th>
                      <th className="py-2 px-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {biz.billWiseProfitRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-slate-500">
                          No sales found.
                        </td>
                      </tr>
                    ) : (
                      biz.billWiseProfitRows.map((s) => (
                        <tr key={s.saleId}>
                          <td className="py-2 px-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedSaleId(s.saleId)}
                              className="font-mono font-semibold text-blue-700 hover:underline"
                            >
                              {s.invoiceNo}
                            </button>
                          </td>
                          <td className="py-2 px-2.5 text-slate-600">{formatDateTime(s.soldAt)}</td>
                          <td className="py-2 px-2.5 font-medium text-slate-900">
                            {s.customerName}
                          </td>
                          <td className="py-2 px-2.5">
                            {s.defaultSaleMode === "BULK" ? "Wholesale" : "Single"}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono">{s.itemCount}</td>
                          <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                            {formatCurrency(s.discountAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono font-bold">
                            {formatCurrency(s.totalAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                            {formatCurrency(s.paidAmount)}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right font-mono ${
                              Number(s.dueAmount) > 0 ? "font-bold text-red-600" : "text-slate-600"
                            }`}
                          >
                            {formatCurrency(s.dueAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right">{s.paymentStatus}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {biz.billWiseProfitRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50/80 font-bold text-slate-900">
                        <td colSpan={5} className="py-2 px-2.5">
                          Total ({biz.billWiseProfitRows.length} sales)
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {formatCurrency(totals.billDisc)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {formatCurrency(totals.billTotal)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                          {formatCurrency(totals.billPaid)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-red-600">
                          {formatCurrency(totals.billDue)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}

            {/* 4. PURCHASE REPORT TAB */}
            {activeTab === "purchases" && biz && totals && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-2.5">Receive No</th>
                      <th className="py-2 px-2.5">Date</th>
                      <th className="py-2 px-2.5">Supplier</th>
                      <th className="py-2 px-2.5">Supplier Inv</th>
                      <th className="py-2 px-2.5 text-right">Items Cost</th>
                      <th className="py-2 px-2.5 text-right">Other Cost</th>
                      <th className="py-2 px-2.5 text-right">Landed Total</th>
                      <th className="py-2 px-2.5 text-right">Paid</th>
                      <th className="py-2 px-2.5 text-right">Payable Due</th>
                      <th className="py-2 px-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {biz.purchaseRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-slate-500">
                          No stock-in purchases found.
                        </td>
                      </tr>
                    ) : (
                      biz.purchaseRows.map((p) => (
                        <tr key={p.purchaseId}>
                          <td className="py-2 px-2.5 font-mono font-semibold text-slate-900">
                            {p.purchaseNo}
                          </td>
                          <td className="py-2 px-2.5 font-mono text-slate-600">{p.purchaseDate}</td>
                          <td className="py-2 px-2.5 font-medium text-slate-900">
                            {p.supplierName}
                          </td>
                          <td className="py-2 px-2.5 font-mono text-slate-500">
                            {p.supplierInvoiceNo || "—"}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono">
                            {formatCurrency(p.totalAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-amber-700">
                            <div>{formatCurrency(p.otherCostAmount)}</div>
                            {p.otherCostNote && (
                              <div className="text-[10px] text-slate-400">{p.otherCostNote}</div>
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono font-bold">
                            {formatCurrency(p.landedTotal)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                            {formatCurrency(p.paidAmount)}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right font-mono ${
                              Number(p.dueAmount) > 0 ? "font-bold text-red-600" : "text-slate-600"
                            }`}
                          >
                            {formatCurrency(p.dueAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right">{p.paymentStatus}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {biz.purchaseRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50/80 font-bold text-slate-900">
                        <td colSpan={4} className="py-2 px-2.5">
                          Total ({biz.purchaseRows.length} receives)
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {formatCurrency(totals.purTotal)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-amber-700">
                          {formatCurrency(totals.purOther)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {formatCurrency(totals.purLanded)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                          {formatCurrency(totals.purPaid)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-red-600">
                          {formatCurrency(totals.purDue)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}

            {/* 5. CUSTOMER BAKI REPORT */}
            {activeTab === "customer_baki" && biz && totals && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-2.5">Customer</th>
                      <th className="py-2 px-2.5">Phone</th>
                      <th className="py-2 px-2.5">Type</th>
                      <th className="py-2 px-2.5 text-right">Credit Limit</th>
                      <th className="py-2 px-2.5 text-right">Baki Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {biz.customerDueRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No open customer Baki dues.
                        </td>
                      </tr>
                    ) : (
                      biz.customerDueRows.map((c) => (
                        <tr key={c.customerId}>
                          <td className="py-2 px-2.5 font-medium text-slate-900">{c.name}</td>
                          <td className="py-2 px-2.5 font-mono text-slate-600">{c.phone || "—"}</td>
                          <td className="py-2 px-2.5">{c.customerType}</td>
                          <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                            {c.creditLimit !== null ? formatCurrency(c.creditLimit) : "Unlimited"}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono font-bold text-red-600">
                            {formatCurrency(c.currentDue)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {biz.customerDueRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50/80 font-bold text-slate-900">
                        <td colSpan={4} className="py-2 px-2.5">
                          Total Open Customer Baki ({biz.customerDueRows.length} customers)
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-red-600">
                          {formatCurrency(totals.custDue)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}

            {/* 6. SUPPLIER PAYABLES REPORT */}
            {activeTab === "supplier_payables" && biz && totals && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-2.5">Supplier</th>
                      <th className="py-2 px-2.5">Company</th>
                      <th className="py-2 px-2.5">Phone</th>
                      <th className="py-2 px-2.5 text-right">Open Payable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {biz.supplierPayableRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500">
                          No open supplier payables.
                        </td>
                      </tr>
                    ) : (
                      biz.supplierPayableRows.map((s) => (
                        <tr key={s.supplierId}>
                          <td className="py-2 px-2.5 font-medium text-slate-900">{s.name}</td>
                          <td className="py-2 px-2.5 text-slate-600">{s.companyName || "—"}</td>
                          <td className="py-2 px-2.5 font-mono text-slate-600">{s.phone || "—"}</td>
                          <td className="py-2 px-2.5 text-right font-mono font-bold text-red-600">
                            {formatCurrency(s.currentPayable)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {biz.supplierPayableRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50/80 font-bold text-slate-900">
                        <td colSpan={3} className="py-2 px-2.5">
                          Total Open Supplier Payables ({biz.supplierPayableRows.length} suppliers)
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-red-600">
                          {formatCurrency(totals.supPayable)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}

            {/* 7. STOCK VALUATION REPORT */}
            {activeTab === "stock" && biz && totals && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-2.5">Product</th>
                      <th className="py-2 px-2.5">SKU</th>
                      <th className="py-2 px-2.5 text-right">Stock</th>
                      <th className="py-2 px-2.5 text-right">Avg Cost</th>
                      <th className="py-2 px-2.5 text-right">Stock Value</th>
                      <th className="py-2 px-2.5 text-right">Retail Value</th>
                      <th className="py-2 px-2.5 text-right">Alert</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {biz.stockValuationRows.map((p) => (
                      <tr key={p.productId}>
                        <td className="py-2 px-2.5 font-medium text-slate-900">{p.name}</td>
                        <td className="py-2 px-2.5 font-mono text-slate-500">{p.sku}</td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {Number(p.currentStock)} {p.unitLabel}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                          {formatCurrency(p.weightedAvgCost)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono font-bold">
                          {formatCurrency(p.stockValue)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                          {formatCurrency(p.retailValue)}
                        </td>
                        <td className="py-2 px-2.5 text-right">
                          {p.isLowStock ? (
                            <Badge variant="warning">Low Stock</Badge>
                          ) : (
                            <span className="text-slate-400">OK</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50/80 font-bold text-slate-900">
                      <td colSpan={4} className="py-2 px-2.5">
                        Total Inventory Valuation ({biz.stockValuationRows.length} SKUs)
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono">
                        {formatCurrency(totals.stockVal)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono">
                        {formatCurrency(totals.retailVal)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* 8. PRICE VARIANCE & STAFF COLLECTIONS TAB */}
            {activeTab === "variance" && pv && (
              <div className="space-y-6">
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                    Manual Price Variance Audit ({pv.variances.length})
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-2 px-2.5">Invoice</th>
                          <th className="py-2 px-2.5">Product</th>
                          <th className="py-2 px-2.5">Mode</th>
                          <th className="py-2 px-2.5 text-right">Qty</th>
                          <th className="py-2 px-2.5 text-right">Suggested</th>
                          <th className="py-2 px-2.5 text-right">Sold</th>
                          <th className="py-2 px-2.5 text-right">Variance / Unit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pv.variances.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-6 text-center text-slate-500">
                              No manual price overrides in selected range.
                            </td>
                          </tr>
                        ) : (
                          pv.variances.map((v) => (
                            <tr key={v.id}>
                              <td className="py-2 px-2.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedSaleId(v.saleId)}
                                  className="font-mono font-semibold text-blue-700 hover:underline"
                                >
                                  {v.invoiceNo}
                                </button>
                              </td>
                              <td className="py-2 px-2.5 font-medium">{v.productName}</td>
                              <td className="py-2 px-2.5">
                                {v.saleMode === "BULK" ? "Wholesale" : "Single"}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono">
                                {Number(v.qty)} {v.unitLabel}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono text-slate-500">
                                {formatCurrency(v.suggestedPrice)}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono font-semibold">
                                {formatCurrency(v.soldPrice)}
                              </td>
                              <td
                                className={`py-2 px-2.5 text-right font-mono font-bold ${
                                  v.isBelowCost
                                    ? "text-red-600"
                                    : Number(v.variancePerUnit) < 0
                                      ? "text-amber-600"
                                      : "text-emerald-700"
                                }`}
                              >
                                {Number(v.variancePerUnit) >= 0 ? "+" : ""}
                                {formatCurrency(v.variancePerUnit)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                    Staff &amp; Cashier Collections ({pv.staffCollections.length})
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-2 px-2.5">Staff Member</th>
                          <th className="py-2 px-2.5 text-right">Invoices</th>
                          <th className="py-2 px-2.5 text-right">Total Billed</th>
                          <th className="py-2 px-2.5 text-right">POS Collected</th>
                          <th className="py-2 px-2.5 text-right">Baki Given</th>
                          <th className="py-2 px-2.5 text-right">Baki Receipts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pv.staffCollections.map((s) => (
                          <tr key={s.userId}>
                            <td className="py-2 px-2.5 font-medium">{s.staffName}</td>
                            <td className="py-2 px-2.5 text-right font-mono">{s.salesCount}</td>
                            <td className="py-2 px-2.5 text-right font-mono font-semibold">
                              {formatCurrency(s.totalBilled)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                              {formatCurrency(s.posCollected)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-red-600">
                              {formatCurrency(s.bakiGiven)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {formatCurrency(s.totalReceiptsCollected)} ({s.receiptCount})
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* 5B. CUSTOMER-WISE PAYMENT & DUE STATEMENT */}
            {activeTab === "customer_statement" && custStmt && (
              <div className="space-y-5">
                {custStmt.mode === "summary" ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-2 px-2.5">Customer</th>
                          <th className="py-2 px-2.5">Phone</th>
                          <th className="py-2 px-2.5">Type</th>
                          <th className="py-2 px-2.5 text-right">Invoices</th>
                          <th className="py-2 px-2.5 text-right">Period Billed</th>
                          <th className="py-2 px-2.5 text-right">Payments</th>
                          <th className="py-2 px-2.5 text-right">Period Paid</th>
                          <th className="py-2 px-2.5 text-right">Current Due</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {custStmt.customerSummaries.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-slate-500">
                              No customers found.
                            </td>
                          </tr>
                        ) : (
                          custStmt.customerSummaries.map((c) => (
                            <tr key={c.customerId}>
                              <td className="py-2 px-2.5 font-medium text-slate-900">
                                <button
                                  type="button"
                                  onClick={() => setSelectedCustomerId(c.customerId)}
                                  className="font-semibold text-blue-700 hover:underline text-left"
                                >
                                  {c.name}
                                </button>
                              </td>
                              <td className="py-2 px-2.5 font-mono text-slate-500">
                                {c.phone ?? "—"}
                              </td>
                              <td className="py-2 px-2.5">{c.customerType}</td>
                              <td className="py-2 px-2.5 text-right font-mono">{c.invoiceCount}</td>
                              <td className="py-2 px-2.5 text-right font-mono">
                                {formatCurrency(c.periodBilled)}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono">{c.paymentCount}</td>
                              <td className="py-2 px-2.5 text-right font-mono text-emerald-700 font-semibold">
                                {formatCurrency(c.periodPaid)}
                              </td>
                              <td
                                className={`py-2 px-2.5 text-right font-mono font-bold ${
                                  Number(c.currentDue) > 0 ? "text-red-600" : "text-slate-700"
                                }`}
                              >
                                {formatCurrency(c.currentDue)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {custStmt.customerSummaries.length > 0 && (
                        <tfoot>
                          <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                            <td colSpan={3} className="py-2 px-2.5">
                              Total ({custStmt.customerSummaries.length} customers)
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {custStmt.customerSummaries.reduce((a, c) => a + c.invoiceCount, 0)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {formatCurrency(
                                custStmt.customerSummaries.reduce(
                                  (a, c) => a + Number(c.periodBilled),
                                  0,
                                ),
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {custStmt.customerSummaries.reduce((a, c) => a + c.paymentCount, 0)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                              {formatCurrency(
                                custStmt.customerSummaries.reduce(
                                  (a, c) => a + Number(c.periodPaid),
                                  0,
                                ),
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-red-600">
                              {formatCurrency(
                                custStmt.customerSummaries.reduce(
                                  (a, c) => a + Number(c.currentDue),
                                  0,
                                ),
                              )}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Customer & Period Summary */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 print:grid-cols-5 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Customer
                        </div>
                        <div className="mt-0.5 font-bold text-slate-900">
                          {custStmt.customer.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {custStmt.customer.phone ?? "No phone"} · {custStmt.customer.customerType}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Opening Due
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-slate-700">
                          {formatCurrency(custStmt.summary.openingDue)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Period Billed ({custStmt.summary.invoiceCount})
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                          {formatCurrency(custStmt.summary.totalBilled)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Period Paid ({custStmt.summary.paymentCount})
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-emerald-700">
                          {formatCurrency(custStmt.summary.totalPaid)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          {toDate ? "Period Closing Due" : "Current Total Due"}
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-sm font-black ${
                            Number(custStmt.summary.closingDue) > 0
                              ? "text-red-600"
                              : "text-emerald-700"
                          }`}
                        >
                          {formatCurrency(custStmt.summary.closingDue)}
                        </div>
                      </div>
                    </div>

                    {/* Date-Wise Summary Table */}
                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                        Date-Wise Payment &amp; Due Summary ({custStmt.dailyRows.length} days)
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              <th className="py-2 px-2.5">Date</th>
                              <th className="py-2 px-2.5 text-right">Invoices</th>
                              <th className="py-2 px-2.5 text-right">Payments</th>
                              <th className="py-2 px-2.5 text-right">Billed Amount</th>
                              <th className="py-2 px-2.5 text-right">Paid Amount</th>
                              <th className="py-2 px-2.5 text-right">Net Change</th>
                              <th className="py-2 px-2.5 text-right">Closing Due</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {custStmt.dailyRows.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-6 text-center text-slate-500">
                                  No invoices or payments found in the selected date range.
                                </td>
                              </tr>
                            ) : (
                              custStmt.dailyRows.map((d) => (
                                <tr key={d.date}>
                                  <td className="py-2 px-2.5 font-mono font-semibold text-slate-900">
                                    {d.date}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono">
                                    {d.invoiceCount}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono">
                                    {d.paymentCount}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono">
                                    {formatCurrency(d.billedAmount)}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono font-semibold text-emerald-700">
                                    {formatCurrency(d.paidAmount)}
                                  </td>
                                  <td
                                    className={`py-2 px-2.5 text-right font-mono ${
                                      Number(d.netChange) > 0
                                        ? "text-red-600"
                                        : Number(d.netChange) < 0
                                          ? "text-emerald-700"
                                          : "text-slate-500"
                                    }`}
                                  >
                                    {Number(d.netChange) > 0 ? "+" : ""}
                                    {formatCurrency(d.netChange)}
                                  </td>
                                  <td
                                    className={`py-2 px-2.5 text-right font-mono font-bold ${
                                      Number(d.closingDue) > 0 ? "text-red-600" : "text-slate-800"
                                    }`}
                                  >
                                    {formatCurrency(d.closingDue)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                          {custStmt.dailyRows.length > 0 && (
                            <tfoot>
                              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                                <td className="py-2 px-2.5">Period Total</td>
                                <td className="py-2 px-2.5 text-right font-mono">
                                  {custStmt.summary.invoiceCount}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono">
                                  {custStmt.summary.paymentCount}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono">
                                  {formatCurrency(custStmt.summary.totalBilled)}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                                  {formatCurrency(custStmt.summary.totalPaid)}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono">—</td>
                                <td className="py-2 px-2.5 text-right font-mono text-red-600">
                                  {formatCurrency(custStmt.summary.closingDue)}
                                </td>
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      </div>
                    </div>

                    {/* Detailed Chronological Ledger */}
                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                        Transaction Ledger ({custStmt.transactions.length})
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              <th className="py-2 px-2.5">Date &amp; Time</th>
                              <th className="py-2 px-2.5">Type</th>
                              <th className="py-2 px-2.5">Reference</th>
                              <th className="py-2 px-2.5">Mode / Method</th>
                              <th className="py-2 px-2.5 text-right">Billed</th>
                              <th className="py-2 px-2.5 text-right">Paid</th>
                              <th className="py-2 px-2.5 text-right">Running Due</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {custStmt.transactions.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-6 text-center text-slate-500">
                                  No transactions in selected date range.
                                </td>
                              </tr>
                            ) : (
                              custStmt.transactions.map((tx) => (
                                <tr key={`${tx.type}-${tx.id}`}>
                                  <td className="py-2 px-2.5 text-slate-600 whitespace-nowrap">
                                    {formatDateTime(tx.date)}
                                  </td>
                                  <td className="py-2 px-2.5">
                                    <Badge variant={tx.type === "PAYMENT" ? "success" : "info"}>
                                      {tx.type === "PAYMENT" ? "Payment" : "Sale"}
                                    </Badge>
                                  </td>
                                  <td className="py-2 px-2.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        tx.type === "SALE"
                                          ? setSelectedSaleId(tx.id)
                                          : setSelectedReceiptId(tx.id)
                                      }
                                      className="font-mono font-semibold text-blue-700 hover:underline"
                                    >
                                      {tx.referenceNo}
                                    </button>
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-600">{tx.modeOrMethod}</td>
                                  <td className="py-2 px-2.5 text-right font-mono">
                                    {Number(tx.billedAmount) > 0
                                      ? formatCurrency(tx.billedAmount)
                                      : "—"}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono font-semibold text-emerald-700">
                                    {Number(tx.paidAmount) > 0
                                      ? formatCurrency(tx.paidAmount)
                                      : "—"}
                                  </td>
                                  <td
                                    className={`py-2 px-2.5 text-right font-mono font-bold ${
                                      Number(tx.balanceAfter) > 0
                                        ? "text-red-600"
                                        : "text-slate-800"
                                    }`}
                                  >
                                    {formatCurrency(tx.balanceAfter)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 6B. SUPPLIER-WISE PAYMENT & PAYABLE STATEMENT */}
            {activeTab === "supplier_statement" && supStmt && (
              <div className="space-y-5">
                {supStmt.mode === "summary" ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-2 px-2.5">Supplier</th>
                          <th className="py-2 px-2.5">Company / Phone</th>
                          <th className="py-2 px-2.5 text-right">Receives</th>
                          <th className="py-2 px-2.5 text-right">Period Billed</th>
                          <th className="py-2 px-2.5 text-right">Vouchers</th>
                          <th className="py-2 px-2.5 text-right">Period Paid</th>
                          <th className="py-2 px-2.5 text-right">Current Payable</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {supStmt.supplierSummaries.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-500">
                              No suppliers found.
                            </td>
                          </tr>
                        ) : (
                          supStmt.supplierSummaries.map((s) => (
                            <tr key={s.supplierId}>
                              <td className="py-2 px-2.5 font-medium text-slate-900">
                                <button
                                  type="button"
                                  onClick={() => setSelectedSupplierId(s.supplierId)}
                                  className="font-semibold text-blue-700 hover:underline text-left"
                                >
                                  {s.name}
                                </button>
                              </td>
                              <td className="py-2 px-2.5 text-slate-500">
                                {[s.companyName, s.phone].filter(Boolean).join(" · ") || "—"}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono">{s.receiveCount}</td>
                              <td className="py-2 px-2.5 text-right font-mono">
                                {formatCurrency(s.periodBilled)}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono">{s.paymentCount}</td>
                              <td className="py-2 px-2.5 text-right font-mono text-emerald-700 font-semibold">
                                {formatCurrency(s.periodPaid)}
                              </td>
                              <td
                                className={`py-2 px-2.5 text-right font-mono font-bold ${
                                  Number(s.currentPayable) > 0 ? "text-amber-700" : "text-slate-700"
                                }`}
                              >
                                {formatCurrency(s.currentPayable)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {supStmt.supplierSummaries.length > 0 && (
                        <tfoot>
                          <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                            <td colSpan={2} className="py-2 px-2.5">
                              Total ({supStmt.supplierSummaries.length} suppliers)
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {supStmt.supplierSummaries.reduce((a, s) => a + s.receiveCount, 0)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {formatCurrency(
                                supStmt.supplierSummaries.reduce(
                                  (a, s) => a + Number(s.periodBilled),
                                  0,
                                ),
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono">
                              {supStmt.supplierSummaries.reduce((a, s) => a + s.paymentCount, 0)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                              {formatCurrency(
                                supStmt.supplierSummaries.reduce(
                                  (a, s) => a + Number(s.periodPaid),
                                  0,
                                ),
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-amber-700">
                              {formatCurrency(
                                supStmt.supplierSummaries.reduce(
                                  (a, s) => a + Number(s.currentPayable),
                                  0,
                                ),
                              )}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 sm:grid-cols-5 print:grid-cols-5 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Supplier
                        </div>
                        <div className="mt-0.5 font-bold text-slate-900">
                          {supStmt.supplier.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {[supStmt.supplier.companyName, supStmt.supplier.phone]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Opening Payable
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-slate-700">
                          {formatCurrency(supStmt.summary.openingPayable)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Period Billed ({supStmt.summary.receiveCount})
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                          {formatCurrency(supStmt.summary.totalBilled)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Period Paid ({supStmt.summary.paymentCount})
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-emerald-700">
                          {formatCurrency(supStmt.summary.totalPaid)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          {toDate ? "Period Closing Payable" : "Current Payable"}
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-sm font-black ${
                            Number(supStmt.summary.closingPayable) > 0
                              ? "text-amber-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {formatCurrency(supStmt.summary.closingPayable)}
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                        Date-Wise Payment &amp; Payable Summary ({supStmt.dailyRows.length} days)
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              <th className="py-2 px-2.5">Date</th>
                              <th className="py-2 px-2.5 text-right">Receives</th>
                              <th className="py-2 px-2.5 text-right">Vouchers</th>
                              <th className="py-2 px-2.5 text-right">Billed Amount</th>
                              <th className="py-2 px-2.5 text-right">Paid Amount</th>
                              <th className="py-2 px-2.5 text-right">Net Change</th>
                              <th className="py-2 px-2.5 text-right">Closing Payable</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {supStmt.dailyRows.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-6 text-center text-slate-500">
                                  No receives or payments found in the selected date range.
                                </td>
                              </tr>
                            ) : (
                              supStmt.dailyRows.map((d) => (
                                <tr key={d.date}>
                                  <td className="py-2 px-2.5 font-mono font-semibold text-slate-900">
                                    {d.date}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono">
                                    {d.receiveCount}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono">
                                    {d.paymentCount}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono">
                                    {formatCurrency(d.billedAmount)}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono font-semibold text-emerald-700">
                                    {formatCurrency(d.paidAmount)}
                                  </td>
                                  <td
                                    className={`py-2 px-2.5 text-right font-mono ${
                                      Number(d.netChange) > 0
                                        ? "text-amber-700"
                                        : Number(d.netChange) < 0
                                          ? "text-emerald-700"
                                          : "text-slate-500"
                                    }`}
                                  >
                                    {Number(d.netChange) > 0 ? "+" : ""}
                                    {formatCurrency(d.netChange)}
                                  </td>
                                  <td
                                    className={`py-2 px-2.5 text-right font-mono font-bold ${
                                      Number(d.closingPayable) > 0
                                        ? "text-amber-700"
                                        : "text-slate-800"
                                    }`}
                                  >
                                    {formatCurrency(d.closingPayable)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                          {supStmt.dailyRows.length > 0 && (
                            <tfoot>
                              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                                <td className="py-2 px-2.5">Period Total</td>
                                <td className="py-2 px-2.5 text-right font-mono">
                                  {supStmt.summary.receiveCount}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono">
                                  {supStmt.summary.paymentCount}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono">
                                  {formatCurrency(supStmt.summary.totalBilled)}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                                  {formatCurrency(supStmt.summary.totalPaid)}
                                </td>
                                <td className="py-2 px-2.5 text-right font-mono">—</td>
                                <td className="py-2 px-2.5 text-right font-mono text-amber-700">
                                  {formatCurrency(supStmt.summary.closingPayable)}
                                </td>
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                        Transaction Ledger ({supStmt.transactions.length})
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              <th className="py-2 px-2.5">Date &amp; Time</th>
                              <th className="py-2 px-2.5">Type</th>
                              <th className="py-2 px-2.5">Reference</th>
                              <th className="py-2 px-2.5">Details</th>
                              <th className="py-2 px-2.5 text-right">Billed</th>
                              <th className="py-2 px-2.5 text-right">Paid</th>
                              <th className="py-2 px-2.5 text-right">Running Payable</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {supStmt.transactions.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-6 text-center text-slate-500">
                                  No transactions in selected date range.
                                </td>
                              </tr>
                            ) : (
                              supStmt.transactions.map((tx) => (
                                <tr key={`${tx.type}-${tx.id}`}>
                                  <td className="py-2 px-2.5 text-slate-600 whitespace-nowrap">
                                    {formatDateTime(tx.date)}
                                  </td>
                                  <td className="py-2 px-2.5">
                                    <Badge variant={tx.type === "PAYMENT" ? "success" : "info"}>
                                      {tx.type === "PAYMENT" ? "Voucher" : "Receive"}
                                    </Badge>
                                  </td>
                                  <td className="py-2 px-2.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        tx.type === "PURCHASE"
                                          ? setSelectedPurchaseId(tx.id)
                                          : setSelectedVoucherId(tx.id)
                                      }
                                      className="font-mono font-semibold text-blue-700 hover:underline"
                                    >
                                      {tx.referenceNo}
                                    </button>
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-600">{tx.modeOrMethod}</td>
                                  <td className="py-2 px-2.5 text-right font-mono">
                                    {Number(tx.billedAmount) > 0
                                      ? formatCurrency(tx.billedAmount)
                                      : "—"}
                                  </td>
                                  <td className="py-2 px-2.5 text-right font-mono font-semibold text-emerald-700">
                                    {Number(tx.paidAmount) > 0
                                      ? formatCurrency(tx.paidAmount)
                                      : "—"}
                                  </td>
                                  <td
                                    className={`py-2 px-2.5 text-right font-mono font-bold ${
                                      Number(tx.balanceAfter) > 0
                                        ? "text-amber-700"
                                        : "text-slate-800"
                                    }`}
                                  >
                                    {formatCurrency(tx.balanceAfter)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "landed_cost_payments" && landedCostRpt && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] text-slate-500">Purchase Cost ({landedCostRpt.summary.receiveCount})</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(landedCostRpt.summary.totalPurchaseCost)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] text-slate-500">Other Costing</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(landedCostRpt.summary.totalOtherCost)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-primary/25 bg-primary/5 p-3">
                    <p className="text-[11px] font-medium text-primary">Total Landed Cost</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-primary">
                      {formatCurrency(landedCostRpt.summary.totalLandedCost)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                    <p className="text-[11px] text-slate-500">Total Paid</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-emerald-700">
                      {formatCurrency(landedCostRpt.summary.totalPaid)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                    <p className="text-[11px] text-slate-500">Remaining Due</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-amber-700">
                      {formatCurrency(landedCostRpt.summary.totalDue)}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-md border border-slate-200">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr className="border-b border-slate-300">
                        <th className="py-2 px-2.5 text-left font-semibold">Date &amp; Receive</th>
                        <th className="py-2 px-2.5 text-left font-semibold">Supplier</th>
                        <th className="py-2 px-2.5 text-left font-semibold">Challan / Inv</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Purchase</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Other Cost</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Landed Cost</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Paid</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Due</th>
                        <th className="py-2 px-2.5 text-center font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {landedCostRpt.rows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-6 text-center text-slate-500">
                            No stock-in receives found for the selected filter.
                          </td>
                        </tr>
                      ) : (
                        landedCostRpt.rows.map((r) => (
                          <tr
                            key={r.id}
                            onClick={() => setSelectedPurchaseId(r.id)}
                            className="cursor-pointer hover:bg-slate-50"
                          >
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              <p className="font-semibold text-primary">{r.purchaseNo}</p>
                              <p className="text-[10px] text-slate-500">{r.purchaseDate}</p>
                            </td>
                            <td className="py-2 px-2.5 font-medium text-slate-900">
                              {r.supplierName}
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap text-slate-600">
                              {r.challanNo ? `Ch #${r.challanNo}` : r.supplierInvoiceNo || "—"}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap">
                              {formatCurrency(r.purchaseAmount)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap text-slate-600">
                              {formatCurrency(r.otherCostAmount)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono font-semibold whitespace-nowrap text-primary">
                              {formatCurrency(r.landedCost)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap text-emerald-700">
                              {formatCurrency(r.paidAmount)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap text-amber-700">
                              {formatCurrency(r.dueAmount)}
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              <Badge
                                variant={
                                  r.paymentStatus === "PAID"
                                    ? "success"
                                    : r.paymentStatus === "PARTIAL"
                                      ? "amber"
                                      : "warning"
                                }
                              >
                                {r.paymentStatus}
                              </Badge>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                      <tr>
                        <td colSpan={3} className="py-2 px-2.5 text-right">
                          Grand Total ({landedCostRpt.summary.receiveCount} Receives)
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap">
                          {formatCurrency(landedCostRpt.summary.totalPurchaseCost)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap">
                          {formatCurrency(landedCostRpt.summary.totalOtherCost)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap text-primary">
                          {formatCurrency(landedCostRpt.summary.totalLandedCost)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap text-emerald-700">
                          {formatCurrency(landedCostRpt.summary.totalPaid)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap text-amber-700">
                          {formatCurrency(landedCostRpt.summary.totalDue)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {activeTab === "profit_payments" && profitPayRpt && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="rounded-lg border border-primary/25 bg-primary/5 p-3">
                    <p className="text-[11px] font-medium text-primary">
                      Total Profit Paid ({profitPayRpt.summary.voucherCount})
                    </p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-primary">
                      {formatCurrency(profitPayRpt.summary.totalProfitPaid)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] text-slate-500">Cash</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(profitPayRpt.summary.cashTotal)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] text-slate-500">bKash</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(profitPayRpt.summary.bkashTotal)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] text-slate-500">Nagad</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(profitPayRpt.summary.nagadTotal)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] text-slate-500">Bank / Card</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(
                        Number(profitPayRpt.summary.bankTotal) +
                          Number(profitPayRpt.summary.cardTotal),
                      )}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-md border border-slate-200">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr className="border-b border-slate-300">
                        <th className="py-2 px-2.5 text-left font-semibold">Voucher # &amp; Date</th>
                        <th className="py-2 px-2.5 text-left font-semibold">Supplier</th>
                        <th className="py-2 px-2.5 text-left font-semibold">Method &amp; Ref</th>
                        <th className="py-2 px-2.5 text-center font-semibold">Challans</th>
                        <th className="py-2 px-2.5 text-center font-semibold">Docs</th>
                        <th className="py-2 px-2.5 text-left font-semibold">Paid By</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Profit Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {profitPayRpt.rows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-500">
                            No profit payment vouchers found for the selected filter.
                          </td>
                        </tr>
                      ) : (
                        profitPayRpt.rows.map((r) => (
                          <tr
                            key={r.id}
                            onClick={() => setSelectedProfitPaymentId(r.id)}
                            className="cursor-pointer hover:bg-slate-50"
                          >
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              <p className="font-semibold text-primary">{r.voucherNo}</p>
                              <p className="text-[10px] text-slate-500">{r.paymentDate}</p>
                            </td>
                            <td className="py-2 px-2.5 font-medium text-slate-900">
                              {r.supplierName ?? "Multiple Suppliers"}
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              <Badge variant="info">{r.paymentMethod}</Badge>
                              {r.referenceNo && (
                                <span className="ml-1.5 text-[11px] text-slate-600">
                                  {r.referenceNo}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-center tabular-nums">
                              {r.challanCount}
                            </td>
                            <td className="py-2 px-2.5 text-center tabular-nums">
                              {r.attachmentCount}
                            </td>
                            <td className="py-2 px-2.5 text-slate-700">{r.paidByName}</td>
                            <td className="py-2 px-2.5 text-right font-mono font-bold whitespace-nowrap text-emerald-700">
                              {formatCurrency(r.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                      <tr>
                        <td colSpan={6} className="py-2 px-2.5 text-right">
                          Grand Total ({profitPayRpt.summary.voucherCount} Vouchers)
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap text-primary">
                          {formatCurrency(profitPayRpt.summary.totalProfitPaid)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <SaleInvoiceModal
        saleId={selectedSaleId}
        onClose={() => setSelectedSaleId(null)}
      />

      <CustomerReceiptModal
        paymentId={selectedReceiptId}
        onClose={() => setSelectedReceiptId(null)}
        canVoid={hasPermission("sales:void")}
      />

      <PurchaseDetailModal
        purchaseId={selectedPurchaseId}
        canVoid={hasPermission("purchases:void")}
        canAttach={hasPermission("purchases:update")}
        canPay={hasPermission("payments:pay_supplier")}
        onClose={() => setSelectedPurchaseId(null)}
        onOpenPayment={(pid) => {
          setSelectedPurchaseId(null);
          setSelectedVoucherId(pid);
        }}
      />

      <VoucherDetailModal
        paymentId={selectedVoucherId}
        canVoid={hasPermission("purchases:void")}
        onClose={() => setSelectedVoucherId(null)}
        onOpenPurchase={(purId) => {
          setSelectedVoucherId(null);
          setSelectedPurchaseId(purId);
        }}
      />

      <ProfitPaymentDetailModal
        paymentId={selectedProfitPaymentId}
        canVoid={hasPermission("purchases:void")}
        onClose={() => setSelectedProfitPaymentId(null)}
      />
    </div>
  );
}
