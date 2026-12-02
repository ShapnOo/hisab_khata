"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Pencil, Plus, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { CollectBakiModal } from "@/features/customers/CollectBakiModal";
import {
  CustomerFormModal,
  CustomerLedgerModal,
} from "@/features/customers/CustomerModals";
import { CustomerReceiptModal } from "@/features/customers/CustomerReceiptModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency } from "@/lib/utils";
import { customersService, type SaveCustomerPayload } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { CustomerRecord, CustomerType } from "@/types/api";

export default function CustomersPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("search") ?? "" : "",
  );
  const [customerType, setCustomerType] = useState<CustomerType | "">("");
  const [isActiveFilter, setIsActiveFilter] = useState<"" | "true" | "false">("");
  const [withDueOnly, setWithDueOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [ledgerCustomerId, setLedgerCustomerId] = useState<string | null>(null);
  const [collectState, setCollectState] = useState<{
    open: boolean;
    customerId?: string;
    saleIds?: string[];
  }>({ open: false });
  const [detailReceiptId, setDetailReceiptId] = useState<string | null>(null);

  const canWrite = hasPermission("customers:write");
  const canCollect = hasPermission("payments:collect");
  const canVoidReceipt = hasPermission("sales:void");

  const customersQuery = useQuery({
    queryKey: ["customers", { page, search, customerType, isActiveFilter, withDueOnly }],
    queryFn: () =>
      customersService.list({
        page,
        limit: 15,
        search: search.trim() || undefined,
        customerType: customerType || undefined,
        isActive: isActiveFilter || undefined,
        withDueOnly,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: (payload: SaveCustomerPayload) =>
      editingCustomer
        ? customersService.update(editingCustomer.id, payload)
        : customersService.create(payload),
    onSuccess: () => {
      toast.success(editingCustomer ? "Customer updated" : "Customer added");
      setFormOpen(false);
      setEditingCustomer(null);
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save customer");
    },
  });

  const columns: DataTableColumn<CustomerRecord>[] = [
    {
      key: "name",
      header: "Customer",
      render: (c) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-foreground">{c.name}</span>
            {c.isWalkIn && <Badge variant="neutral">Walk-in Cash Only</Badge>}
            {!c.isActive && <Badge variant="destructive">Inactive</Badge>}
          </div>
          {c.address && <p className="text-[11px] text-muted-foreground">{c.address}</p>}
        </div>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      render: (c) => <span className="font-mono text-muted-foreground">{c.phone || "—"}</span>,
    },
    {
      key: "type",
      header: "Type",
      render: (c) => (
        <Badge
          variant={
            c.customerType === "WHOLESALE"
              ? "info"
              : c.customerType === "BOTH"
                ? "primary"
                : "neutral"
          }
        >
          {c.customerType}
        </Badge>
      ),
    },
    {
      key: "limit",
      header: "Credit Limit",
      align: "right",
      render: (c) => (
        <span className="tabular-nums text-muted-foreground">
          {c.isWalkIn
            ? "Cash Only"
            : c.creditLimit
              ? formatCurrency(c.creditLimit)
              : "Unlimited"}
        </span>
      ),
    },
    {
      key: "due",
      header: "Current Baki",
      align: "right",
      render: (c) => {
        const due = Number(c.currentDue);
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
      render: (c) => (
        <div
          className="inline-flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button variant="ghost" size="xs" onClick={() => setLedgerCustomerId(c.id)}>
            <BookOpen className="size-3.5" />
            Ledger
          </Button>
          {canCollect && !c.isWalkIn && Number(c.currentDue) > 0 && (
            <Button
              variant="soft"
              size="xs"
              onClick={() => setCollectState({ open: true, customerId: c.id })}
            >
              <Wallet className="size-3.5" />
              Collect Baki
            </Button>
          )}
          {canWrite && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setEditingCustomer(c);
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
        icon={Users}
        title="Customers & Baki Khata"
        subtitle="Manage retail & wholesale buyer accounts, credit limits, and collect customer Baki dues"
        actions={
          <>
            {canCollect && (
              <Button variant="outline" size="sm" onClick={() => setCollectState({ open: true })}>
                <Wallet className="size-4" />
                Collect Baki
              </Button>
            )}
            {canWrite && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingCustomer(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="size-4" />
                Add Customer
              </Button>
            )}
          </>
        }
      />

      <DataTable
        ariaLabel="Customers Khata directory"
        columns={columns}
        rows={customersQuery.data?.data ?? []}
        rowKey={(c) => c.id}
        isLoading={customersQuery.isLoading}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search customer name, phone, or address..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Customer type"
              value={customerType}
              onChange={(e) => {
                setCustomerType(e.target.value as CustomerType | "");
                setPage(1);
              }}
              className="w-36 h-9"
            >
              <option value="">All Types</option>
              <option value="RETAIL">Retail</option>
              <option value="WHOLESALE">Wholesale</option>
              <option value="BOTH">Both</option>
            </Select>

            <Select
              aria-label="Account active status"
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
              variant={withDueOnly ? "primary" : "outline"}
              onClick={() => {
                setWithDueOnly((prev) => !prev);
                setPage(1);
              }}
            >
              {withDueOnly ? "Showing Baki Due Only" : "Baki Due Only"}
            </Button>

            {(search || customerType || isActiveFilter || withDueOnly) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setCustomerType("");
                  setIsActiveFilter("");
                  setWithDueOnly(false);
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>
        }
        pagination={customersQuery.data?.meta}
        onPageChange={setPage}
        onRowClick={(c) => setLedgerCustomerId(c.id)}
        emptyMessage="No customers found."
      />

      {formOpen && (
        <CustomerFormModal
          key={editingCustomer?.id ?? "new-customer"}
          open={formOpen}
          editingCustomer={editingCustomer}
          loading={saveMutation.isPending}
          onClose={() => {
            setFormOpen(false);
            setEditingCustomer(null);
          }}
          onSubmit={(payload) => saveMutation.mutate(payload)}
        />
      )}

      <CustomerLedgerModal
        customerId={ledgerCustomerId}
        canCollect={canCollect}
        onClose={() => setLedgerCustomerId(null)}
        onCollectBaki={(cid, saleIds) =>
          setCollectState({ open: true, customerId: cid, saleIds })
        }
        onOpenReceipt={(pmId) => setDetailReceiptId(pmId)}
      />

      {collectState.open && (
        <CollectBakiModal
          key={`${collectState.customerId ?? ""}-${(collectState.saleIds ?? []).join(",")}`}
          open={collectState.open}
          initialCustomerId={collectState.customerId}
          initialSaleIds={collectState.saleIds}
          onClose={() => setCollectState({ open: false })}
        />
      )}

      <CustomerReceiptModal
        paymentId={detailReceiptId}
        canVoid={canVoidReceipt}
        onClose={() => setDetailReceiptId(null)}
      />
    </div>
  );
}
