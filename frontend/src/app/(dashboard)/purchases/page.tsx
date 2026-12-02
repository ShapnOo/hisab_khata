"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Banknote, Boxes, Eye, Paperclip, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { PurchaseDetailModal } from "@/features/purchases/PurchaseDetailModal";
import { PurchaseReturnModal } from "@/features/purchases/PurchaseReturnModal";
import { MultiReceivePayModal } from "@/features/suppliers/MultiReceivePayModal";
import { VoucherDetailModal } from "@/features/suppliers/VoucherDetailModal";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency } from "@/lib/utils";
import { purchasesService, suppliersService } from "@/services";
import type { PurchaseListItem } from "@/types/api";

export default function PurchasesPage() {
  const { hasPermission } = useAuth();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("search") ?? "" : "",
  );
  const debouncedSearch = useDebouncedValue(search, 250);
  const [supplierId, setSupplierId] = useState("");
  const [supplierSearch, setSupplierSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [receiveStatus, setReceiveStatus] = useState("");
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [selectedMap, setSelectedMap] = useState<Record<string, PurchaseListItem>>({});
  const [payModalState, setPayModalState] = useState<{
    open: boolean;
    supplierId?: string;
    purchaseIds?: string[];
  }>({ open: false });
  const [detailPurchaseId, setDetailPurchaseId] = useState<string | null>(null);
  const [detailPaymentId, setDetailPaymentId] = useState<string | null>(null);
  const [returnModalOpen, setReturnModalOpen] = useState(false);

  const canCreate = hasPermission("purchases:create");
  const canPay = hasPermission("payments:pay_supplier");
  const canAttach = hasPermission("purchases:update");
  const canVoidPurchase = hasPermission("purchases:void");
  const canVoidPayment = hasPermission("purchases:void");

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", "filter-list", supplierSearch],
    queryFn: () =>
      suppliersService.list({
        limit: 100,
        search: supplierSearch || undefined,
      }),
  });

  const purchasesQuery = useQuery({
    queryKey: [
      "purchases",
      { page, search: debouncedSearch, supplierId, paymentStatus, receiveStatus, unpaidOnly, fromDate, toDate },
    ],
    queryFn: () =>
      purchasesService.list({
        page,
        limit: 25,
        search: debouncedSearch.trim() || undefined,
        supplierId: supplierId || undefined,
        paymentStatus: paymentStatus || undefined,
        status: receiveStatus || undefined,
        unpaidOnly,
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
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

  const rows = purchasesQuery.data?.data ?? [];
  const selectedItems = Object.values(selectedMap);
  const activeBatchSupplierId = selectedItems[0]?.supplierId;
  const activeBatchSupplierName = selectedItems[0]?.supplierName;
  const selectedDueTotal = selectedItems.reduce((sum, p) => sum + Number(p.dueAmount || 0), 0);

  const togglePurchaseSelection = (row: PurchaseListItem, checked: boolean) => {
    if (!checked) {
      setSelectedMap((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
      return;
    }

    if (activeBatchSupplierId && activeBatchSupplierId !== row.supplierId) {
      toast.error(
        `You already selected receives from ${activeBatchSupplierName}. Combined vouchers must belong to one supplier.`,
      );
      return;
    }

    setSelectedMap((prev) => ({ ...prev, [row.id]: row }));
  };

  const columns: DataTableColumn<PurchaseListItem>[] = [
    ...(canPay
      ? [
          {
            key: "pick",
            header: "Pay",
            align: "center" as const,
            render: (p: PurchaseListItem) => {
              const selectable = p.status === "COMPLETED" && Number(p.dueAmount) > 0;
              if (!selectable) {
                return <span className="text-muted-foreground/40">—</span>;
              }
              return (
                <div onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedMap[p.id])}
                    aria-label={`Select ${p.purchaseNo} for payment`}
                    onChange={(e) => togglePurchaseSelection(p, e.target.checked)}
                    className="size-3.5 rounded border-border accent-primary cursor-pointer"
                  />
                </div>
              );
            },
          },
        ]
      : []),
    {
      key: "no",
      header: "Receive No",
      render: (p) => (
        <div>
          <span className="font-mono font-bold text-primary">{p.purchaseNo}</span>
          {p.supplierInvoiceNo && (
            <p className="text-[10px] text-muted-foreground">Bill: {p.supplierInvoiceNo}</p>
          )}
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      render: (p) => <span className="text-muted-foreground">{p.purchaseDate}</span>,
    },
    {
      key: "supplier",
      header: "Supplier",
      render: (p) => (
        <div>
          <p className="font-semibold text-foreground">{p.supplierName}</p>
          {p.supplierCompany && (
            <p className="text-[10px] text-muted-foreground">{p.supplierCompany}</p>
          )}
        </div>
      ),
    },
    {
      key: "items",
      header: "Items & Docs",
      render: (p) => (
        <div className="flex items-center gap-1.5">
          <Badge variant="neutral">{p.itemCount} items</Badge>
          {p.attachmentCount > 0 && (
            <Badge variant="info" className="gap-1">
              <Paperclip className="size-2.5" />
              {p.attachmentCount}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "total",
      header: "Bill / Due",
      align: "right",
      render: (p) => (
        <div className="tabular-nums">
          <p className="font-bold text-foreground">{formatCurrency(p.totalAmount)}</p>
          {Number(p.dueAmount) > 0 && p.status === "COMPLETED" && (
            <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
              Due {formatCurrency(p.dueAmount)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) =>
        p.status === "VOIDED" ? (
          <Badge variant="destructive">VOIDED</Badge>
        ) : (
          <Badge
            variant={
              p.paymentStatus === "PAID"
                ? "success"
                : p.paymentStatus === "PARTIAL"
                  ? "amber"
                  : "warning"
            }
          >
            {p.paymentStatus}
          </Badge>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <div
          className="inline-flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {canPay && p.status === "COMPLETED" && Number(p.dueAmount) > 0 && (
            <Button
              variant="soft"
              size="xs"
              onClick={() =>
                setPayModalState({
                  open: true,
                  supplierId: p.supplierId,
                  purchaseIds: [p.id],
                })
              }
            >
              Pay
            </Button>
          )}
          <Button variant="ghost" size="xs" onClick={() => setDetailPurchaseId(p.id)}>
            <Eye className="size-3.5" />
            View
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Boxes}
        title="Stock-In / Purchases"
        subtitle="Multi-item stock receives, challan attachments, and multi-receive supplier payment selection"
        actions={
          <>
            {canPay && selectedItems.length > 0 && (
              <Button
                variant="soft"
                size="sm"
                onClick={() =>
                  setPayModalState({
                    open: true,
                    supplierId: activeBatchSupplierId,
                    purchaseIds: selectedItems.map((i) => i.id),
                  })
                }
              >
                <Banknote className="size-4" />
                Pay {selectedItems.length} Receive{selectedItems.length > 1 ? "s" : ""} (
                {formatCurrency(selectedDueTotal)})
              </Button>
            )}
            {canAttach && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setReturnModalOpen(true)}
              >
                <RotateCcw className="size-4" />
                Stock Return
              </Button>
            )}
            {canCreate && (
              <Link
                href="/purchases/new"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 h-9 text-xs font-bold text-primary-foreground shadow-sm hover:bg-primary/90 transition-all"
              >
                <Plus className="size-4" />
                New Stock-In
              </Link>
            )}
          </>
        }
      />

      <DataTable
        ariaLabel="Stock-in purchases table"
        columns={columns}
        rows={rows}
        rowKey={(p) => p.id}
        isLoading={purchasesQuery.isLoading}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search receive no or supplier bill no..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <SearchableSelect
                options={supplierOptions}
                value={supplierId}
                onSearchChange={setSupplierSearch}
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
              aria-label="Payment status"
              value={paymentStatus}
              onChange={(e) => {
                setPaymentStatus(e.target.value);
                setPage(1);
              }}
              className="w-32 h-9"
            >
              <option value="">Pay: All</option>
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partial</option>
              <option value="DUE">Due</option>
            </Select>

            <Select
              aria-label="Receive status"
              value={receiveStatus}
              onChange={(e) => {
                setReceiveStatus(e.target.value);
                setPage(1);
              }}
              className="w-36 h-9"
            >
              <option value="">Status: All</option>
              <option value="COMPLETED">Completed</option>
              <option value="VOIDED">Voided</option>
            </Select>

            <div className="w-36">
              <DatePicker
                value={fromDate}
                onChange={(val) => {
                  setFromDate(val);
                  setPage(1);
                }}
                placeholder="From date"
                clearable
              />
            </div>

            <div className="w-36">
              <DatePicker
                value={toDate}
                onChange={(val) => {
                  setToDate(val);
                  setPage(1);
                }}
                placeholder="To date"
                clearable
              />
            </div>

            <Button
              size="sm"
              variant={unpaidOnly ? "primary" : "outline"}
              onClick={() => {
                setUnpaidOnly((prev) => !prev);
                setPage(1);
              }}
            >
              Unpaid Only
            </Button>

            {(search || supplierId || paymentStatus || receiveStatus || unpaidOnly || fromDate || toDate) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setSupplierId("");
                  setPaymentStatus("");
                  setReceiveStatus("");
                  setUnpaidOnly(false);
                  setFromDate("");
                  setToDate("");
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}

            {selectedItems.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setSelectedMap({})}>
                Clear Pick ({selectedItems.length})
              </Button>
            )}
          </div>
        }
        pagination={purchasesQuery.data?.meta}
        onPageChange={setPage}
        onRowClick={(p) => setDetailPurchaseId(p.id)}
        emptyMessage="No stock-in receives found yet. Create a New Stock-In to add inventory."
      />

      {payModalState.open && (
        <MultiReceivePayModal
          key={`${payModalState.supplierId ?? ""}-${(payModalState.purchaseIds ?? []).join(",")}`}
          open={payModalState.open}
          initialSupplierId={payModalState.supplierId}
          initialPurchaseIds={payModalState.purchaseIds}
          onClose={() => setPayModalState({ open: false })}
          onSuccess={() => setSelectedMap({})}
        />
      )}

      <PurchaseDetailModal
        purchaseId={detailPurchaseId}
        canVoid={canVoidPurchase}
        canAttach={canAttach}
        canPay={canPay}
        onClose={() => setDetailPurchaseId(null)}
        onPayReceive={(supId, purId) =>
          setPayModalState({ open: true, supplierId: supId, purchaseIds: [purId] })
        }
        onOpenPayment={(pmId) => setDetailPaymentId(pmId)}
      />

      <VoucherDetailModal
        paymentId={detailPaymentId}
        canVoid={canVoidPayment}
        onClose={() => setDetailPaymentId(null)}
        onOpenPurchase={(purId) => setDetailPurchaseId(purId)}
      />

      <PurchaseReturnModal
        open={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
      />
    </div>
  );
}
