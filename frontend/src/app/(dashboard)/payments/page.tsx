"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, Eye, Receipt, Users, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { CollectBakiModal } from "@/features/customers/CollectBakiModal";
import { CustomerReceiptModal } from "@/features/customers/CustomerReceiptModal";
import { PurchaseDetailModal } from "@/features/purchases/PurchaseDetailModal";
import { MultiReceivePayModal } from "@/features/suppliers/MultiReceivePayModal";
import { VoucherDetailModal } from "@/features/suppliers/VoucherDetailModal";
import { useAuth } from "@/hooks/useAuth";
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
  const [supplierId, setSupplierId] = useState("");
  const [supStatusFilter, setSupStatusFilter] = useState("");
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [detailPaymentId, setDetailPaymentId] = useState<string | null>(null);
  const [detailPurchaseId, setDetailPurchaseId] = useState<string | null>(null);

  // Customer Baki Collections state
  const [custPage, setCustPage] = useState(1);
  const [customerId, setCustomerId] = useState("");
  const [custStatusFilter, setCustStatusFilter] = useState("");
  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [detailReceiptId, setDetailReceiptId] = useState<string | null>(null);

  const canPaySupplier = hasPermission("payments:pay_supplier");
  const canCollectBaki = hasPermission("payments:collect");
  const canVoidPurchase = hasPermission("purchases:void");
  const canAttachPurchase = hasPermission("purchases:update");
  const canVoidSaleReceipt = hasPermission("sales:void");

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", "payments-filter"],
    queryFn: () => suppliersService.list({ limit: 100 }),
  });

  const customersQuery = useQuery({
    queryKey: ["customers", "payments-filter"],
    queryFn: () => customersService.list({ limit: 100 }),
  });

  const supplierPaymentsQuery = useQuery({
    queryKey: ["supplier-payments", { supPage, supplierId, supStatusFilter }],
    queryFn: () =>
      supplierPaymentsService.list({
        page: supPage,
        limit: 15,
        supplierId: supplierId || undefined,
        status: supStatusFilter || undefined,
      }),
    enabled: activeTab === "supplier",
  });

  const customerPaymentsQuery = useQuery({
    queryKey: ["customer-payments", { custPage, customerId, custStatusFilter }],
    queryFn: () =>
      customerPaymentsService.list({
        page: custPage,
        limit: 15,
        customerId: customerId || undefined,
        status: custStatusFilter || undefined,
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

  const supplierColumns: DataTableColumn<SupplierPaymentListItem>[] = [
    {
      key: "voucher",
      header: "Voucher No",
      render: (pm) => <span className="font-mono font-bold text-primary">{pm.voucherNo}</span>,
    },
    {
      key: "paidAt",
      header: "Paid At",
      render: (pm) => <span className="text-muted-foreground">{formatDateTime(pm.paidAt)}</span>,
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
        <div className="flex items-center gap-1.5">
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
      render: (pm) => <span className="tabular-nums font-bold">{formatCurrency(pm.amount)}</span>,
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
      render: (pm) => <span className="font-mono font-bold text-primary">{pm.receiptNo}</span>,
    },
    {
      key: "paidAt",
      header: "Collected At",
      render: (pm) => <span className="text-muted-foreground">{formatDateTime(pm.paidAt)}</span>,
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
        <div className="flex items-center gap-1.5">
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
        <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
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
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-56">
                <SearchableSelect
                  options={supplierOptions}
                  value={supplierId}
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
                aria-label="Voucher status"
                value={supStatusFilter}
                onChange={(e) => {
                  setSupStatusFilter(e.target.value);
                  setSupPage(1);
                }}
                className="w-36 h-9"
              >
                <option value="">All Status</option>
                <option value="COMPLETED">Completed</option>
                <option value="VOIDED">Voided</option>
              </Select>
            </div>
          }
          pagination={supplierPaymentsQuery.data?.meta}
          onPageChange={setSupPage}
          onRowClick={(pm) => setDetailPaymentId(pm.id)}
          emptyMessage="No supplier payment vouchers generated yet."
        />
      ) : (
        <DataTable
          ariaLabel="Customer Baki collection receipts"
          columns={customerColumns}
          rows={customerPaymentsQuery.data?.data ?? []}
          rowKey={(pm) => pm.id}
          isLoading={customerPaymentsQuery.isLoading}
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-56">
                <SearchableSelect
                  options={customerOptions}
                  value={customerId}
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
                aria-label="Receipt status"
                value={custStatusFilter}
                onChange={(e) => {
                  setCustStatusFilter(e.target.value);
                  setCustPage(1);
                }}
                className="w-36 h-9"
              >
                <option value="">All Status</option>
                <option value="COMPLETED">Completed</option>
                <option value="VOIDED">Voided</option>
              </Select>
            </div>
          }
          pagination={customerPaymentsQuery.data?.meta}
          onPageChange={setCustPage}
          onRowClick={(pm) => setDetailReceiptId(pm.id)}
          emptyMessage="No customer Baki receipts recorded yet."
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
