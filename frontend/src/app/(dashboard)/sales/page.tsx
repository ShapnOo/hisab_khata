"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Plus, ReceiptText, RotateCcw, Search } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { SaleInvoiceModal } from "@/features/sales/SaleInvoiceModal";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { customersService, salesService } from "@/services";
import type {
  SaleListItem,
  SaleMode,
  SalePaymentStatus,
  SaleStatus,
} from "@/types/api";

export default function SalesPage() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("sales:create");

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("search") ?? "" : "",
  );
  const debouncedSearch = useDebouncedValue(search, 250);
  const [customerId, setCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [saleMode, setSaleMode] = useState<SaleMode | "">("");
  const [paymentStatus, setPaymentStatus] = useState<SalePaymentStatus | "">("");
  const [status, setStatus] = useState<SaleStatus | "">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

  const { data: customersRes } = useQuery({
    queryKey: ["sales-filter-customers", customerSearch],
    queryFn: () =>
      customersService.list({
        limit: 100,
        search: customerSearch || undefined,
      }),
  });

  const { data: salesRes, isLoading } = useQuery({
    queryKey: [
      "sales",
      page,
      debouncedSearch,
      customerId,
      saleMode,
      paymentStatus,
      status,
      fromDate,
      toDate,
    ],
    queryFn: () =>
      salesService.list({
        page,
        limit: 25,
        search: debouncedSearch.trim() || undefined,
        customerId: customerId || undefined,
        defaultSaleMode: saleMode,
        paymentStatus,
        status,
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
  });

  const customers = useMemo(() => customersRes?.data ?? [], [customersRes]);
  const rows = salesRes?.data ?? [];
  const meta = salesRes?.meta;

  const hasFilters = Boolean(
    search || customerId || saleMode || paymentStatus || status || fromDate || toDate
  );

  const resetFilters = () => {
    setPage(1);
    setSearch("");
    setCustomerId("");
    setSaleMode("");
    setPaymentStatus("");
    setStatus("");
    setFromDate("");
    setToDate("");
  };

  const columns: DataTableColumn<SaleListItem>[] = [
    {
      key: "invoiceNo",
      header: "Invoice",
      render: (row) => (
        <div>
          <button
            type="button"
            onClick={() => setSelectedSaleId(row.id)}
            className="font-mono text-xs font-semibold text-primary hover:underline"
          >
            {row.invoiceNo}
          </button>
          <div className="text-[11px] text-muted-foreground">{formatDateTime(row.createdAt)}</div>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (row) => (
        <div>
          <div className="font-medium text-foreground">{row.customerName}</div>
          <div className="text-xs text-muted-foreground">{row.customerPhone || "—"}</div>
        </div>
      ),
    },
    {
      key: "mode",
      header: "Mode",
      render: (row) => (
        <Badge variant={row.defaultSaleMode === "BULK" ? "info" : "neutral"}>
          {row.defaultSaleMode === "BULK" ? "Wholesale" : "Single"}
        </Badge>
      ),
    },
    {
      key: "total",
      header: "Total",
      className: "text-right",
      render: (row) => (
        <div className="text-right font-mono font-semibold text-foreground">
          {formatCurrency(row.totalAmount)}
          <div className="text-[11px] font-normal text-muted-foreground">
            {row.itemCount} {row.itemCount === 1 ? "item" : "items"}
          </div>
        </div>
      ),
    },
    {
      key: "paidDue",
      header: "Paid / Baki",
      className: "text-right",
      render: (row) => (
        <div className="text-right font-mono text-xs">
          <div className="text-success">{formatCurrency(row.paidAmount)}</div>
          <div className={Number(row.dueAmount) > 0 ? "font-semibold text-destructive" : "text-muted-foreground"}>
            Due: {formatCurrency(row.dueAmount)}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          <Badge
            variant={
              row.paymentStatus === "PAID"
                ? "success"
                : row.paymentStatus === "PARTIAL"
                  ? "warning"
                  : "destructive"
            }
          >
            {row.paymentStatus}
          </Badge>
          {row.status === "VOIDED" && <Badge variant="destructive">VOIDED</Badge>}
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Button variant="outline" size="sm" onClick={() => setSelectedSaleId(row.id)}>
          View / Print
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales & Invoices"
        subtitle="Search Single & Wholesale invoices by date, customer, mode, or payment status."
        icon={ReceiptText}
        actions={
          canCreate ? (
            <Link href="/pos">
              <Button>
                <Plus className="h-4 w-4" />
                New POS Sale
              </Button>
            </Link>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border/70 bg-card p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="relative xl:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search invoice no or customer..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="pl-9"
          />
        </div>

        <SearchableSelect
          value={customerId}
          onChange={(val) => {
            setPage(1);
            setCustomerId(val);
          }}
          onSearchChange={setCustomerSearch}
          placeholder="All Customers"
          options={[
            { value: "", label: "All Customers" },
            ...customers.map((c) => ({
              value: c.id,
              label: c.name,
              sublabel: c.phone || c.customerType,
            })),
          ]}
        />

        <Select
          value={saleMode}
          onChange={(e) => {
            setPage(1);
            setSaleMode(e.target.value as SaleMode | "");
          }}
        >
          <option value="">All Modes</option>
          <option value="SINGLE">Single</option>
          <option value="BULK">Wholesale</option>
        </Select>

        <Select
          value={paymentStatus}
          onChange={(e) => {
            setPage(1);
            setPaymentStatus(e.target.value as SalePaymentStatus | "");
          }}
        >
          <option value="">All Payment States</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partial</option>
          <option value="DUE">Baki Due</option>
        </Select>

        <DatePicker
          value={fromDate}
          onChange={(val) => {
            setPage(1);
            setFromDate(val);
          }}
          placeholder="From date"
        />

        <div className="flex items-center gap-2">
          <DatePicker
            value={toDate}
            onChange={(val) => {
              setPage(1);
              setToDate(val);
            }}
            placeholder="To date"
          />
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters} title="Reset filters">
              <RotateCcw className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <DataTable
        ariaLabel="Sales and invoices table"
        columns={columns}
        rows={rows}
        isLoading={isLoading}
        rowKey={(row) => row.id}
        emptyMessage="No sales invoices found. Try clearing your filters or create a new invoice from Quick POS Sale."
        pagination={meta}
        onPageChange={setPage}
      />

      <SaleInvoiceModal
        saleId={selectedSaleId}
        onClose={() => setSelectedSaleId(null)}
      />
    </div>
  );
}
