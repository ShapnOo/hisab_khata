"use client";

import React, { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  CheckSquare,
  Eye,
  Paperclip,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select } from "@/components/ui/FormField";
import { ProfitPaymentDetailModal } from "@/features/suppliers/ProfitPaymentDetailModal";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency } from "@/lib/utils";
import { profitPaymentsService, suppliersService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type {
  PayableProfitReceive,
  PaymentMethod,
  ProfitPaymentListItem,
} from "@/types/api";

const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "CASH", label: "Cash" },
  { value: "BKASH", label: "bKash" },
  { value: "NAGAD", label: "Nagad" },
  { value: "BANK", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
];

function getTodayDateString(): string {
  const now = new Date(Date.now() + 6 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

interface SelectedProfitEntry {
  receive: PayableProfitReceive;
  amount: string;
}

export default function ProfitPaymentsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canPay = hasPermission("payments:pay_supplier");
  const canVoid = hasPermission("purchases:void");

  const [activeTab, setActiveTab] = useState<"pay" | "history">(canPay ? "pay" : "history");

  // --- Shared Supplier Filter ---
  const [supplierSearch, setSupplierSearch] = useState("");
  const suppliersQuery = useQuery({
    queryKey: ["suppliers", "profit-payment-filter", supplierSearch],
    queryFn: () =>
      suppliersService.list({
        limit: 50,
        activeOnly: true,
        search: supplierSearch.trim() || undefined,
      }),
  });

  const supplierOptions = useMemo(
    () => [
      { value: "", label: "All Suppliers" },
      ...(suppliersQuery.data?.data ?? []).map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.companyName || s.phone || undefined,
      })),
    ],
    [suppliersQuery.data],
  );

  // --- Pay Profit State ---
  const [receivePage, setReceivePage] = useState(1);
  const [receiveSearch, setReceiveSearch] = useState("");
  const debouncedReceiveSearch = useDebouncedValue(receiveSearch, 250);
  const [receiveSupplierId, setReceiveSupplierId] = useState("");
  const [onlyUnpaid, setOnlyUnpaid] = useState(true);

  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedProfitEntry>>({});
  const [lumpSumInput, setLumpSumInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paymentDate, setPaymentDate] = useState(getTodayDateString);
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const receivesQuery = useQuery({
    queryKey: [
      "profit-payable-receives",
      receivePage,
      debouncedReceiveSearch,
      receiveSupplierId,
      onlyUnpaid,
    ],
    queryFn: () =>
      profitPaymentsService.listReceives({
        page: receivePage,
        limit: 25,
        search: debouncedReceiveSearch.trim() || undefined,
        supplierId: receiveSupplierId || undefined,
        onlyUnpaid,
      }),
    enabled: activeTab === "pay",
  });

  const currentReceives = receivesQuery.data?.data ?? [];

  const selectedEntries = useMemo(() => Object.values(selectedMap), [selectedMap]);
  const totalPayAmount = useMemo(
    () =>
      selectedEntries.reduce((sum, entry) => {
        const val = Number(entry.amount);
        return sum + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0),
    [selectedEntries],
  );

  const hasInvalidSelection = useMemo(
    () =>
      selectedEntries.some((entry) => {
        const val = Number(entry.amount);
        return !Number.isFinite(val) || val <= 0;
      }),
    [selectedEntries],
  );

  const toggleSelectReceive = (r: PayableProfitReceive) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[r.id]) {
        delete next[r.id];
      } else {
        const rem = Number(r.remainingProfit);
        const defaultAmt = rem > 0 ? rem.toFixed(2) : Math.max(0, Number(r.totalProfit)).toFixed(2);
        next[r.id] = { receive: r, amount: defaultAmt };
      }
      return next;
    });
  };

  const updateSelectedAmount = (purchaseId: string, amount: string) => {
    setSelectedMap((prev) => {
      const existing = prev[purchaseId];
      if (!existing) return prev;
      return {
        ...prev,
        [purchaseId]: { ...existing, amount },
      };
    });
  };

  const handleSelectAllOnPage = () => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      const allSelected =
        currentReceives.length > 0 && currentReceives.every((r) => Boolean(next[r.id]));
      if (allSelected) {
        for (const r of currentReceives) {
          delete next[r.id];
        }
      } else {
        for (const r of currentReceives) {
          if (!next[r.id]) {
            const rem = Number(r.remainingProfit);
            const defaultAmt =
              rem > 0 ? rem.toFixed(2) : Math.max(0, Number(r.totalProfit)).toFixed(2);
            next[r.id] = { receive: r, amount: defaultAmt };
          }
        }
      }
      return next;
    });
  };

  const handleAutoSplitLumpSum = () => {
    const target = Number(lumpSumInput);
    if (!Number.isFinite(target) || target <= 0) {
      toast.error("Enter a positive lump sum profit amount first");
      return;
    }

    const sorted = [...currentReceives].sort((a, b) =>
      a.purchaseDate.localeCompare(b.purchaseDate),
    );
    let remaining = target;
    const next: Record<string, SelectedProfitEntry> = {};

    for (const r of sorted) {
      const due = Math.max(0, Number(r.remainingProfit));
      if (remaining > 0.001 && due > 0) {
        const payHere = Math.min(due, remaining);
        next[r.id] = { receive: r, amount: payHere.toFixed(2) };
        remaining = Math.max(0, remaining - payHere);
      }
    }

    setSelectedMap(next);
    if (remaining > 0.01) {
      toast.info(
        `${formatCurrency(target - remaining)} allocated; ${formatCurrency(remaining)} exceeds visible remaining profit.`,
      );
    }
  };

  const payMutation = useMutation({
    mutationFn: async () => {
      const payment = await profitPaymentsService.create({
        paymentDate,
        paymentMethod,
        referenceNo: referenceNo.trim() || null,
        notes: notes.trim() || null,
        allocations: selectedEntries.map((entry) => ({
          purchaseId: entry.receive.id,
          amount: Number(Number(entry.amount).toFixed(2)),
        })),
      });

      if (pendingFiles.length > 0) {
        try {
          await profitPaymentsService.addAttachments(payment.id, pendingFiles);
        } catch (attErr) {
          toast.warning(
            attErr instanceof ApiClientError
              ? `Profit payment saved, but attachment upload failed: ${attErr.message}`
              : "Profit payment saved, but attachment upload failed",
          );
        }
      }

      return payment;
    },
    onSuccess: (created) => {
      toast.success(`Profit payment ${created.voucherNo} recorded`);
      setSelectedMap({});
      setLumpSumInput("");
      setReferenceNo("");
      setNotes("");
      setPendingFiles([]);
      setDetailPaymentId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["profit-payable-receives"] });
      void queryClient.invalidateQueries({ queryKey: ["profit-payments"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save profit payment");
    },
  });

  // --- History State ---
  const [historyPage, setHistoryPage] = useState(1);
  const [historySearch, setHistorySearch] = useState("");
  const debouncedHistorySearch = useDebouncedValue(historySearch, 250);
  const [historySupplierId, setHistorySupplierId] = useState("");
  const [historyMethod, setHistoryMethod] = useState<"" | PaymentMethod>("");
  const [historyStatus, setHistoryStatus] = useState<"" | "COMPLETED" | "VOIDED">("");
  const [detailPaymentId, setDetailPaymentId] = useState<string | null>(null);

  const historyQuery = useQuery({
    queryKey: [
      "profit-payments",
      historyPage,
      debouncedHistorySearch,
      historySupplierId,
      historyMethod,
      historyStatus,
    ],
    queryFn: () =>
      profitPaymentsService.list({
        page: historyPage,
        limit: 25,
        search: debouncedHistorySearch.trim() || undefined,
        supplierId: historySupplierId || undefined,
        paymentMethod: historyMethod || undefined,
        status: historyStatus || undefined,
      }),
    enabled: activeTab === "history",
  });

  const receiveColumns: DataTableColumn<PayableProfitReceive>[] = [
    {
      key: "pick",
      header: "Pick",
      render: (r) => {
        const checked = Boolean(selectedMap[r.id]);
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleSelectReceive(r);
            }}
            className="inline-flex items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label={`Select ${r.purchaseNo}`}
          >
            {checked ? (
              <CheckSquare className="size-4 text-primary" />
            ) : (
              <Square className="size-4" />
            )}
          </button>
        );
      },
    },
    {
      key: "challan",
      header: "Challan & Receive #",
      render: (r) => (
        <div>
          <p className="font-semibold text-foreground">
            {r.challanNo ? `Challan #${r.challanNo}` : r.purchaseNo}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {r.purchaseNo} · {r.challanDate || r.purchaseDate}
          </p>
        </div>
      ),
    },
    {
      key: "supplier",
      header: "Supplier",
      render: (r) => (
        <div>
          <p className="font-medium text-foreground">{r.supplierName}</p>
          <p className="text-[10px] text-muted-foreground">{r.itemCount} products</p>
        </div>
      ),
    },
    {
      key: "costSale",
      header: "Cost / Sale",
      align: "right",
      render: (r) => (
        <div className="tabular-nums text-[11px]">
          <p className="text-muted-foreground">Cost: {formatCurrency(r.landedCost)}</p>
          <p className="font-medium text-foreground">Sale: {formatCurrency(r.expectedSaleValue)}</p>
        </div>
      ),
    },
    {
      key: "profit",
      header: "Total & Paid Profit",
      align: "right",
      render: (r) => (
        <div className="tabular-nums text-[11px]">
          <p className="font-semibold text-emerald-700">{formatCurrency(r.totalProfit)}</p>
          <p className="text-muted-foreground">Paid: {formatCurrency(r.paidProfit)}</p>
        </div>
      ),
    },
    {
      key: "remaining",
      header: "Remaining Profit",
      align: "right",
      render: (r) => (
        <span className="font-bold tabular-nums text-primary">
          {formatCurrency(r.remainingProfit)}
        </span>
      ),
    },
    {
      key: "payAmount",
      header: "Pay Profit (৳)",
      align: "right",
      render: (r) => {
        const entry = selectedMap[r.id];
        const rem = Math.max(0, Number(r.remainingProfit));
        if (!entry) {
          return <span className="text-[11px] text-muted-foreground">—</span>;
        }
        return (
          <div
            className="flex flex-col items-end gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <Input
              type="number"
              step="0.01"
              min="0.01"
              value={entry.amount}
              onChange={(e) => updateSelectedAmount(r.id, e.target.value)}
              className="h-8 w-28 text-right font-semibold tabular-nums"
            />
            {rem > 0 && (
              <div className="flex items-center gap-1 text-[10px]">
                <button
                  type="button"
                  onClick={() => updateSelectedAmount(r.id, (rem / 2).toFixed(2))}
                  className="rounded bg-secondary px-1.5 py-0.5 font-semibold hover:bg-secondary/80"
                >
                  50%
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedAmount(r.id, rem.toFixed(2))}
                  className="rounded bg-secondary px-1.5 py-0.5 font-semibold hover:bg-secondary/80"
                >
                  Full
                </button>
              </div>
            )}
          </div>
        );
      },
    },
  ];

  const historyColumns: DataTableColumn<ProfitPaymentListItem>[] = [
    {
      key: "voucherNo",
      header: "Voucher # & Date",
      render: (p) => (
        <div>
          <p className="font-semibold text-foreground">{p.voucherNo}</p>
          <p className="text-[11px] text-muted-foreground">{p.paymentDate}</p>
        </div>
      ),
    },
    {
      key: "supplier",
      header: "Supplier & Challans",
      render: (p) => (
        <div>
          <p className="font-medium text-foreground">
            {p.supplierName ?? "Multiple Suppliers"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {p.allocationCount} challan{p.allocationCount === 1 ? "" : "s"} · By {p.paidByName}
          </p>
        </div>
      ),
    },
    {
      key: "method",
      header: "Method & Ref",
      render: (p) => (
        <div className="flex items-center gap-1.5">
          <Badge variant="info">{p.paymentMethod}</Badge>
          {p.referenceNo && (
            <span className="text-[11px] text-muted-foreground">{p.referenceNo}</span>
          )}
          {p.attachmentCount > 0 && (
            <Badge variant="neutral" className="gap-1">
              <Paperclip className="size-2.5" />
              {p.attachmentCount}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "amount",
      header: "Profit Paid",
      align: "right",
      render: (p) => (
        <span className="font-bold tabular-nums text-emerald-700">
          {formatCurrency(p.amount)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge variant={p.status === "COMPLETED" ? "success" : "destructive"}>
          {p.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Button variant="outline" size="xs" onClick={() => setDetailPaymentId(p.id)}>
            <Eye className="size-3.5" />
            View &amp; Print
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Profit Payment"
        subtitle="Pay product profit across one or multiple challans with payment method & slip attachments"
        icon={Banknote}
        actions={
          <div className="flex items-center gap-2">
            {canPay && (
              <Button
                variant={activeTab === "pay" ? "primary" : "outline"}
                size="sm"
                onClick={() => setActiveTab("pay")}
              >
                <Plus className="size-3.5" />
                Pay Profit (Multi-Challan)
              </Button>
            )}
            <Button
              variant={activeTab === "history" ? "primary" : "outline"}
              size="sm"
              onClick={() => setActiveTab("history")}
            >
              <Receipt className="size-3.5" />
              Profit Vouchers
            </Button>
          </div>
        }
      />

      {activeTab === "pay" ? (
        <div className="space-y-4">
          {/* Payment Builder & Method Card */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Selected Challans ({selectedEntries.length}) · Total Profit Payment:{" "}
                  <span className="text-primary">{formatCurrency(totalPayAmount)}</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  Pick one or multiple challans below, set how much profit to pay, choose your
                  payment method, and attach payment slips.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="number"
                  step="0.01"
                  min="1"
                  value={lumpSumInput}
                  onChange={(e) => setLumpSumInput(e.target.value)}
                  placeholder="Lump sum ৳"
                  className="h-8 w-32 text-right tabular-nums"
                />
                <Button type="button" variant="outline" size="xs" onClick={handleAutoSplitLumpSum}>
                  <Sparkles className="size-3" />
                  Auto-Split
                </Button>
                <Button type="button" variant="outline" size="xs" onClick={handleSelectAllOnPage}>
                  Select / Unselect Page
                </Button>
                {selectedEntries.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setSelectedMap({})}
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <FieldWrapper label="Payment Method" htmlFor="pp-method" required>
                <Select
                  id="pp-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </FieldWrapper>

              <FieldWrapper label="Payment Date" required>
                <DatePicker value={paymentDate} onChange={setPaymentDate} />
              </FieldWrapper>

              <FieldWrapper label="Reference / Trx ID" htmlFor="pp-ref">
                <Input
                  id="pp-ref"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="bKash TrxID, bank slip, cheque..."
                />
              </FieldWrapper>

              <FieldWrapper label="Notes" htmlFor="pp-notes">
                <Input
                  id="pp-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional remark"
                />
              </FieldWrapper>
            </div>

            {/* Multi-file Attachments */}
            <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Paperclip className="size-3.5 text-primary" />
                  Payment Slip / Receipt Attachments (Multiple — JPG, PNG, WebP, PDF)
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="size-3" />
                    Add Attachments
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      selectedEntries.length === 0 ||
                      totalPayAmount <= 0 ||
                      hasInvalidSelection ||
                      !paymentDate
                    }
                    loading={payMutation.isPending}
                    onClick={() => payMutation.mutate()}
                  >
                    <Banknote className="size-3.5" />
                    Confirm Profit Payment ({formatCurrency(totalPayAmount)})
                  </Button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const chosen = Array.from(e.target.files ?? []);
                    if (chosen.length > 0) {
                      setPendingFiles((prev) => [...prev, ...chosen]);
                    }
                    e.target.value = "";
                  }}
                />
              </div>

              {pendingFiles.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {pendingFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px]"
                    >
                      <span className="max-w-[200px] truncate font-medium text-foreground">
                        {file.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {(file.size / 1024).toFixed(0)} KB
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Remove ${file.name}`}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Optional: Attach one or multiple bKash/Nagad screenshots, bank deposit slips, or
                  PDFs.
                </p>
              )}
            </div>
          </div>

          {/* Challan Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-border bg-card p-3.5 items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={receiveSearch}
                onChange={(e) => {
                  setReceiveSearch(e.target.value);
                  setReceivePage(1);
                }}
                placeholder="Search challan #, receive #, supplier..."
                className="pl-8"
              />
            </div>

            <SearchableSelect
              options={supplierOptions}
              value={receiveSupplierId}
              onChange={(val) => {
                setReceiveSupplierId(val);
                setReceivePage(1);
              }}
              onSearchChange={setSupplierSearch}
              placeholder="All Suppliers"
            />

            <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUnpaid}
                onChange={(e) => {
                  setOnlyUnpaid(e.target.checked);
                  setReceivePage(1);
                }}
                className="size-4 rounded border-border accent-primary"
              />
              Show only challans with remaining profit
            </label>
          </div>

          <DataTable
            ariaLabel="Challans with payable profit"
            columns={receiveColumns}
            rows={currentReceives}
            rowKey={(r) => r.id}
            isLoading={receivesQuery.isLoading}
            emptyMessage="No matching challans/receives found."
            pagination={receivesQuery.data?.meta}
            onPageChange={setReceivePage}
            onRowClick={toggleSelectReceive}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-border bg-card p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Search voucher #, ref, supplier..."
                className="pl-8"
              />
            </div>

            <SearchableSelect
              options={supplierOptions}
              value={historySupplierId}
              onChange={(val) => {
                setHistorySupplierId(val);
                setHistoryPage(1);
              }}
              onSearchChange={setSupplierSearch}
              placeholder="All Suppliers"
            />

            <select
              value={historyMethod}
              onChange={(e) => {
                setHistoryMethod(e.target.value as "" | PaymentMethod);
                setHistoryPage(1);
              }}
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All Payment Methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              value={historyStatus}
              onChange={(e) => {
                setHistoryStatus(e.target.value as "" | "COMPLETED" | "VOIDED");
                setHistoryPage(1);
              }}
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All Statuses</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="VOIDED">VOIDED</option>
            </select>
          </div>

          <DataTable
            ariaLabel="Profit payment vouchers"
            columns={historyColumns}
            rows={historyQuery.data?.data ?? []}
            rowKey={(p) => p.id}
            isLoading={historyQuery.isLoading}
            emptyMessage="No profit payment vouchers recorded yet."
            pagination={historyQuery.data?.meta}
            onPageChange={setHistoryPage}
            onRowClick={(p) => setDetailPaymentId(p.id)}
          />
        </div>
      )}

      <ProfitPaymentDetailModal
        paymentId={detailPaymentId}
        canVoid={canVoid}
        onClose={() => setDetailPaymentId(null)}
      />
    </div>
  );
}
