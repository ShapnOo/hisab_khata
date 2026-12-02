"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, BookOpen, Pencil, Plus, Truck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { MultiReceivePayModal } from "@/features/suppliers/MultiReceivePayModal";
import {
  SupplierFormModal,
  SupplierLedgerModal,
  type SaveSupplierPayload,
} from "@/features/suppliers/SupplierModals";
import { VoucherDetailModal } from "@/features/suppliers/VoucherDetailModal";
import { PurchaseDetailModal } from "@/features/purchases/PurchaseDetailModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency } from "@/lib/utils";
import { suppliersService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { SupplierRecord } from "@/types/api";

export default function SuppliersPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("search") ?? "" : "",
  );
  const [isActiveFilter, setIsActiveFilter] = useState<"" | "true" | "false">("");
  const [withPayableOnly, setWithPayableOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierRecord | null>(null);
  const [ledgerSupplierId, setLedgerSupplierId] = useState<string | null>(null);
  const [payState, setPayState] = useState<{
    open: boolean;
    supplierId?: string;
    purchaseIds?: string[];
  }>({ open: false });
  const [detailPurchaseId, setDetailPurchaseId] = useState<string | null>(null);
  const [detailPaymentId, setDetailPaymentId] = useState<string | null>(null);

  const canCreate = hasPermission("suppliers:write");
  const canUpdate = hasPermission("suppliers:write");
  const canPay = hasPermission("payments:pay_supplier");
  const canAttach = hasPermission("purchases:update");
  const canVoidPurchase = hasPermission("purchases:void");
  const canVoidPayment = hasPermission("purchases:void");

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", { page, search, isActiveFilter, withPayableOnly }],
    queryFn: () =>
      suppliersService.list({
        page,
        limit: 25,
        search: search.trim() || undefined,
        isActive: isActiveFilter || undefined,
        withPayableOnly,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: (payload: SaveSupplierPayload) =>
      editingSupplier
        ? suppliersService.update(editingSupplier.id, payload)
        : suppliersService.create(payload),
    onSuccess: () => {
      toast.success(editingSupplier ? "Supplier updated" : "Supplier added");
      setFormOpen(false);
      setEditingSupplier(null);
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save supplier");
    },
  });

  const columns: DataTableColumn<SupplierRecord>[] = [
    {
      key: "name",
      header: "Supplier",
      render: (s) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-foreground">{s.name}</span>
            {!s.isActive && <Badge variant="neutral">Inactive</Badge>}
          </div>
          {s.companyName && (
            <p className="text-[11px] text-muted-foreground">{s.companyName}</p>
          )}
        </div>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      render: (s) => <span className="font-mono text-muted-foreground">{s.phone || "—"}</span>,
    },
    {
      key: "opening",
      header: "Opening Due",
      align: "right",
      render: (s) => (
        <span className="tabular-nums text-muted-foreground">
          {formatCurrency(s.openingPayable)}
        </span>
      ),
    },
    {
      key: "payable",
      header: "Current Payable",
      align: "right",
      render: (s) => {
        const due = Number(s.currentPayable);
        return (
          <Badge variant={due > 0 ? "amber" : "success"} className="tabular-nums">
            {formatCurrency(due)}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (s) => (
        <div
          className="inline-flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button variant="ghost" size="xs" onClick={() => setLedgerSupplierId(s.id)}>
            <BookOpen className="size-3.5" />
            Ledger
          </Button>
          {canPay && Number(s.currentPayable) > 0 && (
            <Button
              variant="soft"
              size="xs"
              onClick={() => setPayState({ open: true, supplierId: s.id })}
            >
              <Banknote className="size-3.5" />
              Pay Due
            </Button>
          )}
          {canUpdate && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setEditingSupplier(s);
                setFormOpen(true);
              }}
            >
              <Pencil className="size-3.5" />
              Edit
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Truck}
        title="Suppliers & Payables"
        subtitle="Manage product suppliers, inspect unpaid receives, and settle multiple receives in one voucher"
        actions={
          <>
            {canPay && (
              <Button variant="outline" size="sm" onClick={() => setPayState({ open: true })}>
                <Banknote className="size-4" />
                Pay Supplier
              </Button>
            )}
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingSupplier(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="size-4" />
                Add Supplier
              </Button>
            )}
          </>
        }
      />

      <DataTable
        ariaLabel="Suppliers directory"
        columns={columns}
        rows={suppliersQuery.data?.data ?? []}
        rowKey={(s) => s.id}
        isLoading={suppliersQuery.isLoading}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search supplier name, phone, or company..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Supplier active status"
              value={isActiveFilter}
              onChange={(e) => {
                setIsActiveFilter(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
              className="w-32 h-9"
            >
              <option value="">All Status</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
            </Select>
            <Button
              size="sm"
              variant={withPayableOnly ? "primary" : "outline"}
              onClick={() => {
                setWithPayableOnly((prev) => !prev);
                setPage(1);
              }}
            >
              {withPayableOnly ? "Showing Payable Due Only" : "Payable Due Only"}
            </Button>
            {(search || isActiveFilter || withPayableOnly) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setIsActiveFilter("");
                  setWithPayableOnly(false);
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>
        }
        pagination={suppliersQuery.data?.meta}
        onPageChange={setPage}
        onRowClick={(s) => setLedgerSupplierId(s.id)}
        emptyMessage="No suppliers found. Add your first supplier when bringing stock in."
      />

      {formOpen && (
        <SupplierFormModal
          key={editingSupplier?.id ?? "new-supplier"}
          open={formOpen}
          editingSupplier={editingSupplier}
          loading={saveMutation.isPending}
          onClose={() => {
            setFormOpen(false);
            setEditingSupplier(null);
          }}
          onSubmit={(payload) => saveMutation.mutate(payload)}
        />
      )}

      <SupplierLedgerModal
        supplierId={ledgerSupplierId}
        canPay={canPay}
        onClose={() => setLedgerSupplierId(null)}
        onPayReceives={(supplierId, purchaseIds) =>
          setPayState({ open: true, supplierId, purchaseIds })
        }
        onOpenPurchase={(purchaseId) => setDetailPurchaseId(purchaseId)}
        onOpenPayment={(paymentId) => setDetailPaymentId(paymentId)}
      />

      {payState.open && (
        <MultiReceivePayModal
          key={`${payState.supplierId ?? ""}-${(payState.purchaseIds ?? []).join(",")}`}
          open={payState.open}
          initialSupplierId={payState.supplierId}
          initialPurchaseIds={payState.purchaseIds}
          onClose={() => setPayState({ open: false })}
        />
      )}

      <PurchaseDetailModal
        purchaseId={detailPurchaseId}
        canVoid={canVoidPurchase}
        canAttach={canAttach}
        canPay={canPay}
        onClose={() => setDetailPurchaseId(null)}
        onPayReceive={(supplierId, purchaseId) =>
          setPayState({ open: true, supplierId, purchaseIds: [purchaseId] })
        }
        onOpenPayment={(paymentId) => setDetailPaymentId(paymentId)}
      />

      <VoucherDetailModal
        paymentId={detailPaymentId}
        canVoid={canVoidPayment}
        onClose={() => setDetailPaymentId(null)}
        onOpenPurchase={(purchaseId) => setDetailPurchaseId(purchaseId)}
      />
    </div>
  );
}
