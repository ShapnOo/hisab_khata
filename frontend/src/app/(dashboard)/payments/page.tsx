"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, Eye, Receipt, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { UpcomingSliceCard } from "@/components/shared/UpcomingSliceCard";
import { PurchaseDetailModal } from "@/features/purchases/PurchaseDetailModal";
import { MultiReceivePayModal } from "@/features/suppliers/MultiReceivePayModal";
import { VoucherDetailModal } from "@/features/suppliers/VoucherDetailModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { supplierPaymentsService, suppliersService } from "@/services";
import type { SupplierPaymentListItem } from "@/types/api";

export default function PaymentsPage() {
  const { hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState<"supplier" | "customer">("supplier");
  const [page, setPage] = useState(1);
  const [supplierId, setSupplierId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [detailPaymentId, setDetailPaymentId] = useState<string | null>(null);
  const [detailPurchaseId, setDetailPurchaseId] = useState<string | null>(null);

  const canPaySupplier = hasPermission("payments:pay_supplier");
  const canVoidPayment = hasPermission("purchases:void");
  const canVoidPurchase = hasPermission("purchases:void");
  const canAttachPurchase = hasPermission("purchases:update");

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", "payments-filter"],
    queryFn: () => suppliersService.list({ limit: 100 }),
  });

  const paymentsQuery = useQuery({
    queryKey: ["supplier-payments", { page, supplierId, statusFilter }],
    queryFn: () =>
      supplierPaymentsService.list({
        page,
        limit: 15,
        supplierId: supplierId || undefined,
        status: statusFilter || undefined,
      }),
    enabled: activeTab === "supplier",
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

  const columns: DataTableColumn<SupplierPaymentListItem>[] = [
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

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Receipt}
        title="Payments & Baki Ledger"
        subtitle="Multi-receive supplier payment vouchers (live) & customer Baki collections (Slice 4)"
        actions={
          activeTab === "supplier" && canPaySupplier ? (
            <Button size="sm" onClick={() => setPayModalOpen(true)}>
              <Banknote className="size-4" />
              New Multi-Receive Payment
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
          Customer Baki Collection
          <Badge variant="neutral" className="ml-1">
            Slice 4
          </Badge>
        </Button>
      </div>

      {activeTab === "supplier" ? (
        <DataTable
          ariaLabel="Supplier payment vouchers"
          columns={columns}
          rows={paymentsQuery.data?.data ?? []}
          rowKey={(pm) => pm.id}
          isLoading={paymentsQuery.isLoading}
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-56">
                <SearchableSelect
                  options={supplierOptions}
                  value={supplierId}
                  onChange={(val) => {
                    setSupplierId(val);
                    setPage(1);
                  }}
                  placeholder="All Suppliers"
                  searchPlaceholder="Filter supplier..."
                  clearable
                />
              </div>

              <Select
                aria-label="Voucher status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-36 h-9"
              >
                <option value="">All Status</option>
                <option value="COMPLETED">Completed</option>
                <option value="VOIDED">Voided</option>
              </Select>
            </div>
          }
          pagination={paymentsQuery.data?.meta}
          onPageChange={setPage}
          onRowClick={(pm) => setDetailPaymentId(pm.id)}
          emptyMessage="No supplier payment vouchers generated yet."
        />
      ) : (
        <UpcomingSliceCard
          slice="Slice 4"
          title="Customer Baki Collections"
          description="Collect customer Baki dues across unpaid sales invoices and print customer ledger receipts — coming next in Slice 4."
        />
      )}

      {payModalOpen && (
        <MultiReceivePayModal
          key="payments-page-multi-pay"
          open={payModalOpen}
          onClose={() => setPayModalOpen(false)}
        />
      )}

      <VoucherDetailModal
        paymentId={detailPaymentId}
        canVoid={canVoidPayment}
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
    </div>
  );
}
