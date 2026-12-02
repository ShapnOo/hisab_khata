"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, Eye, Receipt, Users, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { CollectBakiModal } from "@/features/customers/CollectBakiModal";
import { CustomerReceiptModal } from "@/features/customers/CustomerReceiptModal";
import { PurchaseDetailModal } from "@/features/purchases/PurchaseDetailModal";
import { MultiReceivePayModal } from "@/features/suppliers/MultiReceivePayModal";
import { VoucherDetailModal } from "@/features/suppliers/VoucherDetailModal";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import {
  customerPaymentsService,
  customersService,
  supplierPaymentsService,
  suppliersService,
} from "@/services";
import type { CustomerPaymentListItem, SupplierPaymentListItem } from "@/types/api";

export default function PaymentsPage() {
  const { hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState<"supplier" | "customer">("supplier");

  // Supplier Payments state
  const [supPage, setSupPage] = useState(1);
  const [supSearch, setSupSearch] = useState("");
  const debouncedSupSearch = useDebouncedValue(supSearch, 250);
  const [supplierId, setSupplierId] = useState("");
  const [supMethod, setSupMethod] = useState("");
  const [supStatusFilter, setSupStatusFilter] = useState("");
  const [supFromDate, setSupFromDate] = useState("");
  const [supToDate, setSupToDate] = useState("");
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [detailPaymentId, setDetailPaymentId] = useState<string | null>(null);
  const [detailPurchaseId, setDetailPurchaseId] = useState<string | null>(null);

  // Customer Baki Collections state
  const [custPage, setCustPage] = useState(1);
  const [custSearch, setCustSearch] = useState("");
  const debouncedCustSearch = useDebouncedValue(custSearch, 250);
  const [customerId, setCustomerId] = useState("");
  const [custMethod, setCustMethod] = useState("");
  const [custStatusFilter, setCustStatusFilter] = useState("");
  const [custFromDate, setCustFromDate] = useState("");
  const [custToDate, setCustToDate] = useState("");
  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [detailReceiptId, setDetailReceiptId] = useState<string | null>(null);

  const canPaySupplier = hasPermission("payments:pay_supplier");
  const canCollectBaki = hasPermission("payments:collect");
  const canVoidPurchase = hasPermission("purchases:void");
  const canAttachPurchase = hasPermission("purchases:update");
  const canVoidSaleReceipt = hasPermission("sales:void");

  const [supplierFilterSearch, setSupplierFilterSearch] = useState("");
  const [customerFilterSearch, setCustomerFilterSearch] = useState("");

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", "payments-filter", supplierFilterSearch],
    queryFn: () =>
      suppliersService.list({
        limit: 100,
        search: supplierFilterSearch || undefined,
      }),
  });

  const customersQuery = useQuery({
    queryKey: ["customers", "payments-filter", customerFilterSearch],
    queryFn: () =>
      customersService.list({
        limit: 100,
        search: customerFilterSearch || undefined,
      }),
  });

  const supplierPaymentsQuery = useQuery({
    queryKey: [
      "supplier-payments",
      { supPage, supSearch: debouncedSupSearch, supplierId, supMethod, supStatusFilter, supFromDate, supToDate },
    ],
    queryFn: () =>
      supplierPaymentsService.list({
        page: supPage,
        limit: 25,
        search: debouncedSupSearch.trim() || undefined,
        supplierId: supplierId || undefined,
        paymentMethod: supMethod || undefined,
        status: supStatusFilter || undefined,
        from: supFromDate || undefined,
        to: supToDate || undefined,
      }),
    enabled: activeTab === "supplier",
  });

  const customerPaymentsQuery = useQuery({
    queryKey: [
      "customer-payments",
      { custPage, custSearch: debouncedCustSearch, customerId, custMethod, custStatusFilter, custFromDate, custToDate },
    ],
    queryFn: () =>
      customerPaymentsService.list({
        page: custPage,
        limit: 25,
        search: debouncedCustSearch.trim() || undefined,
        customerId: customerId || undefined,
        paymentMethod: custMethod || undefined,
        status: custStatusFilter || undefined,
        from: custFromDate || undefined,
        to: custToDate || undefined,
      }),
    enabled: activeTab === "customer",
  });

  const supplierOptions = useMemo(
    () =>
      (suppliersQuery.data?.data ?? []).map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.companyName ?? s.phone ?? undefined,
      })),
    [suppliersQuery.data],
  );

  const customerOptions = useMemo(
    () =>
      (customersQuery.data?.data ?? [])
        .filter((c) => !c.isWalkIn)
        .map((c) => ({
          value: c.id,
          label: c.name,
          sublabel: c.phone ?? c.customerType,
        })),
    [customersQuery.data],
  );

  const hasSupFilters = Boolean(
    supSearch || supplierId || supMethod || supStatusFilter || supFromDate || supToDate,
  );
  const hasCustFilters = Boolean(
    custSearch || customerId || custMethod || custStatusFilter || custFromDate || custToDate,
  );

  const supplierColumns: DataTableColumn<SupplierPaymentListItem>[] = [
    {
      key: "voucher",
      header: "Voucher No",
      render: (pm) => (
        <span className="font-mono font-bold text-primary whitespace-nowrap">{pm.voucherNo}</span>
      ),
    },
    {
      key: "paidAt",
      header: "Paid At",
      render: (pm) => (
        <span className="text-muted-foreground whitespace-nowrap">{formatDateTime(pm.paidAt)}</span>
      ),
    },
    {
      key: "supplier",
      header: "Supplier",
      render: (pm) => (
        <div>
          <p className="font-semibold text-foreground">{pm.supplierName}</p>
          {pm.supplierCompany && (
            <p className="text-[10px] text-muted-foreground">{pm.supplierCompany}</p>
          )}
        </div>
      ),
    },
    {
      key: "method",
      header: "Method & Receives",
      render: (pm) => (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <Badge variant="info">{pm.paymentMethod}</Badge>
          <Badge variant="neutral">
            {pm.receiveCount} receive{pm.receiveCount === 1 ? "" : "s"}
          </Badge>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Total Paid",
      align: "right",
      render: (pm) => (
        <span className="tabular-nums font-bold whitespace-nowrap">{formatCurrency(pm.amount)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (pm) => (
        <Badge variant={pm.status === "VOIDED" ? "destructive" : "success"}>{pm.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (pm) => (
        <Button
          variant="ghost"
          size="xs"
          onClick={(e) => {
            e.stopPropagation();
            setDetailPaymentId(pm.id);
          }}
        >
          <Eye className="size-3.5" />
          Details
        </Button>
      ),
    },
  ];

  const customerColumns: DataTableColumn<CustomerPaymentListItem>[] = [
    {
      key: "receipt",
      header: "Receipt No",
      render: (pm) => (
        <span className="font-mono font-bold text-primary whitespace-nowrap">{pm.receiptNo}</span>
      ),
    },
    {
      key: "paidAt",
      header: "Collected At",
      render: (pm) => (
        <span className="text-muted-foreground whitespace-nowrap">{formatDateTime(pm.paidAt)}</span>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (pm) => (
        <div>
          <p className="font-semibold text-foreground">{pm.customerName}</p>
          <p className="text-[10px] text-muted-foreground">{pm.customerPhone || pm.customerType}</p>
        </div>
      ),
    },
    {
      key: "method",
      header: "Method",
      render: (pm) => (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <Badge variant="info">{pm.paymentMethod}</Badge>
          {pm.invoiceCount > 0 ? (
            <Badge variant="neutral">{pm.invoiceCount} inv</Badge>
          ) : (
            <Badge variant="neutral">Khata Baki</Badge>
          )}
        </div>
      ),
    },
    {
      key: "amount",
      header: "Collected",
      align: "right",
      render: (pm) => (
        <span className="tabular-nums whitespace-nowrap font-bold text-emerald-600 dark:text-emerald-400">
          {formatCurrency(pm.amount)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (pm) => (
        <Badge variant={pm.status === "VOIDED" ? "destructive" : "success"}>{pm.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (pm) => (
        <Button
          variant="ghost"
          size="xs"
          onClick={(e) => {
            e.stopPropagation();
            setDetailReceiptId(pm.id);
          }}
        >
          <Eye className="size-3.5" />
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Receipt}
        title="Payments & Baki Ledger"
        subtitle="Settle multi-receive supplier vouchers and collect customer Baki receipts"
        actions={
          activeTab === "supplier" && canPaySupplier ? (
            <Button size="sm" onClick={() => setPayModalOpen(true)}>
              <Banknote className="size-4" />
              New Multi-Receive Payment
            </Button>
          ) : activeTab === "customer" && canCollectBaki ? (
            <Button size="sm" onClick={() => setCollectModalOpen(true)}>
              <Wallet className="size-4" />
              Collect Customer Baki
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <Button
          size="sm"
          variant={activeTab === "supplier" ? "primary" : "outline"}
          onClick={() => setActiveTab("supplier")}
        >
          <Banknote className="size-4" />
          Supplier Payment Vouchers
        </Button>
        <Button
          size="sm"
          variant={activeTab === "customer" ? "primary" : "outline"}
          onClick={() => setActiveTab("customer")}
        >
          <Users className="size-4" />
          Customer Baki Collections
        </Button>
      </div>

      {activeTab === "supplier" ? (
        <DataTable
          ariaLabel="Supplier payment vouchers"
          columns={supplierColumns}
          rows={supplierPaymentsQuery.data?.data ?? []}
          rowKey={(pm) => pm.id}
          isLoading={supplierPaymentsQuery.isLoading}
          searchValue={supSearch}
          onSearchChange={(val) => {
            setSupSearch(val);
            setSupPage(1);
          }}
          searchPlaceholder="Search voucher no, TrxID/ref, or supplier..."
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-48">
                <SearchableSelect
                  options={supplierOptions}
                  value={supplierId}
                  onSearchChange={setSupplierFilterSearch}
                  onChange={(val) => {
                    setSupplierId(val);
                    setSupPage(1);
                  }}
                  placeholder="All Suppliers"
                  searchPlaceholder="Filter supplier..."
                  clearable
                />
              </div>

              <Select
                aria-label="Payment method"
                value={supMethod}
                onChange={(e) => {
                  setSupMethod(e.target.value);
                  setSupPage(1);
                }}
                className="w-36 h-9"
              >
                <option value="">All Methods</option>
                <option value="CASH">Cash</option>
                <option value="BKASH">bKash</option>
                <option value="NAGAD">Nagad</option>
                <option value="BANK">Bank Transfer</option>
                <option value="CARD">Card</option>
              </Select>

              <Select
                aria-label="Voucher status"
                value={supStatusFilter}
                onChange={(e) => {
                  setSupStatusFilter(e.target.value);
                  setSupPage(1);
                }}
                className="w-32 h-9"
              >
                <option value="">All Status</option>
                <option value="COMPLETED">Completed</option>
                <option value="VOIDED">Voided</option>
              </Select>

              <div className="w-36">
                <DatePicker
                  value={supFromDate}
                  onChange={(val) => {
                    setSupFromDate(val);
                    setSupPage(1);
                  }}
                  placeholder="From date"
                  clearable
                />
              </div>

              <div className="w-36">
                <DatePicker
                  value={supToDate}
                  onChange={(val) => {
                    setSupToDate(val);
                    setSupPage(1);
                  }}
                  placeholder="To date"
                  clearable
                />
              </div>

              {hasSupFilters && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSupSearch("");
                    setSupplierId("");
                    setSupMethod("");
                    setSupStatusFilter("");
                    setSupFromDate("");
                    setSupToDate("");
                    setSupPage(1);
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
          }
          pagination={supplierPaymentsQuery.data?.meta}
          onPageChange={setSupPage}
          onRowClick={(pm) => setDetailPaymentId(pm.id)}
          emptyMessage="No supplier payment vouchers match your filters."
        />
      ) : (
        <DataTable
          ariaLabel="Customer Baki collection receipts"
          columns={customerColumns}
          rows={customerPaymentsQuery.data?.data ?? []}
          rowKey={(pm) => pm.id}
          isLoading={customerPaymentsQuery.isLoading}
          searchValue={custSearch}
          onSearchChange={(val) => {
            setCustSearch(val);
            setCustPage(1);
          }}
          searchPlaceholder="Search receipt no, TrxID/ref, or customer..."
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-48">
                <SearchableSelect
                  options={customerOptions}
                  value={customerId}
                  onSearchChange={setCustomerFilterSearch}
                  onChange={(val) => {
                    setCustomerId(val);
                    setCustPage(1);
                  }}
                  placeholder="All Customers"
                  searchPlaceholder="Filter customer..."
                  clearable
                />
              </div>

              <Select
                aria-label="Collection method"
                value={custMethod}
                onChange={(e) => {
                  setCustMethod(e.target.value);
                  setCustPage(1);
                }}
                className="w-36 h-9"
              >
                <option value="">All Methods</option>
                <option value="CASH">Cash</option>
                <option value="BKASH">bKash</option>
                <option value="NAGAD">Nagad</option>
                <option value="BANK">Bank Transfer</option>
                <option value="CARD">Card</option>
              </Select>

              <Select
                aria-label="Receipt status"
                value={custStatusFilter}
                onChange={(e) => {
                  setCustStatusFilter(e.target.value);
                  setCustPage(1);
                }}
                className="w-32 h-9"
              >
                <option value="">All Status</option>
                <option value="COMPLETED">Completed</option>
                <option value="VOIDED">Voided</option>
              </Select>

              <div className="w-36">
                <DatePicker
                  value={custFromDate}
                  onChange={(val) => {
                    setCustFromDate(val);
                    setCustPage(1);
                  }}
                  placeholder="From date"
                  clearable
                />
              </div>

              <div className="w-36">
                <DatePicker
                  value={custToDate}
                  onChange={(val) => {
                    setCustToDate(val);
                    setCustPage(1);
                  }}
                  placeholder="To date"
                  clearable
                />
              </div>

              {hasCustFilters && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setCustSearch("");
                    setCustomerId("");
                    setCustMethod("");
                    setCustStatusFilter("");
                    setCustFromDate("");
                    setCustToDate("");
                    setCustPage(1);
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
          }
          pagination={customerPaymentsQuery.data?.meta}
          onPageChange={setCustPage}
          onRowClick={(pm) => setDetailReceiptId(pm.id)}
          emptyMessage="No customer Baki receipts match your filters."
        />
      )}

      {payModalOpen && (
        <MultiReceivePayModal
          key="payments-page-multi-pay"
          open={payModalOpen}
          onClose={() => setPayModalOpen(false)}
        />
      )}

      {collectModalOpen && (
        <CollectBakiModal
          key="payments-page-collect-baki"
          open={collectModalOpen}
          onClose={() => setCollectModalOpen(false)}
        />
      )}

      <VoucherDetailModal
        paymentId={detailPaymentId}
        canVoid={canVoidPurchase}
        onClose={() => setDetailPaymentId(null)}
        onOpenPurchase={(purId) => setDetailPurchaseId(purId)}
      />

      <PurchaseDetailModal
        purchaseId={detailPurchaseId}
        canVoid={canVoidPurchase}
        canAttach={canAttachPurchase}
        canPay={canPaySupplier}
        onClose={() => setDetailPurchaseId(null)}
        onOpenPayment={(pmId) => setDetailPaymentId(pmId)}
      />

      <CustomerReceiptModal
        paymentId={detailReceiptId}
        canVoid={canVoidSaleReceipt}
        onClose={() => setDetailReceiptId(null)}
      />
    </div>
  );
}
