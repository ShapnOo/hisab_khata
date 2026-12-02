"use client";

import React, { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, CheckSquare, Paperclip, Sparkles, Square, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { NativeModal } from "@/components/shared/NativeModal";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { formatCurrency, generateUUID } from "@/lib/utils";
import { supplierPaymentsService, suppliersService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { PaymentMethod, SupplierPaymentDetail } from "@/types/api";

export interface MultiReceivePayModalProps {
  open: boolean;
  initialSupplierId?: string;
  initialPurchaseIds?: string[];
  onClose: () => void;
  onSuccess?: (payment: SupplierPaymentDetail) => void;
}

interface RowOverride {
  checked?: boolean;
  amount?: string;
}

const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "CASH", label: "Cash" },
  { value: "BKASH", label: "bKash" },
  { value: "NAGAD", label: "Nagad" },
  { value: "BANK", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
];

export function MultiReceivePayModal({
  open,
  initialSupplierId = "",
  initialPurchaseIds = [],
  onClose,
  onSuccess,
}: MultiReceivePayModalProps) {
  const queryClient = useQueryClient();

  const [supplierId, setSupplierId] = useState(initialSupplierId);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [overrides, setOverrides] = useState<Record<string, RowOverride>>({});
  const [lumpSumInput, setLumpSumInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateUUID());

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", "active-select", supplierSearch],
    queryFn: () =>
      suppliersService.list({
        limit: 100,
        search: supplierSearch || undefined,
        activeOnly: true,
      }),
    enabled: open,
  });

  const ledgerQuery = useQuery({
    queryKey: ["supplier-ledger", supplierId],
    queryFn: () => suppliersService.getLedger(supplierId),
    enabled: open && Boolean(supplierId),
  });

  const supplierOptions = useMemo(
    () =>
      (suppliersQuery.data?.data ?? []).map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.companyName ?? s.phone ?? undefined,
        badge: Number(s.currentPayable) > 0 ? `Due ${formatCurrency(s.currentPayable)}` : undefined,
      })),
    [suppliersQuery.data],
  );

  const unpaidReceives = useMemo(
    () => ledgerQuery.data?.unpaidReceives ?? [],
    [ledgerQuery.data],
  );

  const hasInitialPurchaseFilter =
    Boolean(initialSupplierId) &&
    supplierId === initialSupplierId &&
    initialPurchaseIds.length > 0;

  const resolvedRows = useMemo(
    () =>
      unpaidReceives.map((r) => {
        const override = overrides[r.id];
        const defaultChecked = hasInitialPurchaseFilter
          ? initialPurchaseIds.includes(r.id)
          : true;
        const checked = override?.checked ?? defaultChecked;
        const amountStr = override?.amount ?? Number(r.dueAmount).toFixed(2);
        const amountNum = Number(amountStr);
        const dueNum = Number(r.dueAmount);
        const isInvalid =
          checked && (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > dueNum + 0.001);

        return {
          ...r,
          checked,
          amountStr,
          amountNum: Number.isFinite(amountNum) ? amountNum : 0,
          dueNum,
          isInvalid,
        };
      }),
    [unpaidReceives, overrides, hasInitialPurchaseFilter, initialPurchaseIds],
  );

  const selectedRows = resolvedRows.filter((r) => r.checked);
  const totalPayAmount = selectedRows.reduce((sum, r) => sum + Math.max(0, r.amountNum), 0);
  const hasInvalidRow = selectedRows.some((r) => r.isInvalid);

  const rotateKeyAndSetOverrides = (
    updater: (prev: Record<string, RowOverride>) => Record<string, RowOverride>,
  ) => {
    setIdempotencyKey(generateUUID());
    setOverrides(updater);
  };

  const handleSelectAll = (checked: boolean) => {
    rotateKeyAndSetOverrides(() => {
      const next: Record<string, RowOverride> = {};
      for (const r of unpaidReceives) {
        next[r.id] = {
          checked,
          amount: Number(r.dueAmount).toFixed(2),
        };
      }
      return next;
    });
  };

  const handleDistributeLumpSum = () => {
    const target = Number(lumpSumInput);
    if (!Number.isFinite(target) || target <= 0) {
      toast.error("Enter a positive lump sum amount first");
      return;
    }

    // Oldest receives first (ascending purchaseDate)
    const sorted = [...unpaidReceives].sort((a, b) =>
      a.purchaseDate.localeCompare(b.purchaseDate),
    );
    let remaining = target;
    const next: Record<string, RowOverride> = {};

    for (const r of sorted) {
      const due = Number(r.dueAmount);
      if (remaining > 0.001 && due > 0) {
        const payHere = Math.min(due, remaining);
        next[r.id] = {
          checked: true,
          amount: payHere.toFixed(2),
        };
        remaining = Math.max(0, remaining - payHere);
      } else {
        next[r.id] = {
          checked: false,
          amount: Number(r.dueAmount).toFixed(2),
        };
      }
    }

    rotateKeyAndSetOverrides(() => next);
    if (remaining > 0.01) {
      toast.info(
        `${formatCurrency(target - remaining)} allocated across open receives; ${formatCurrency(remaining)} exceeds open receive dues.`,
      );
    }
  };

  const payMutation = useMutation({
    mutationFn: async () => {
      const payment = await supplierPaymentsService.create(
        {
          supplierId,
          paymentMethod,
          referenceNo: referenceNo.trim() || null,
          notes: notes.trim() || null,
          allocations: selectedRows.map((r) => ({
            purchaseId: r.id,
            amount: Number(r.amountNum.toFixed(2)),
          })),
        },
        idempotencyKey,
      );

      if (pendingFiles.length > 0) {
        try {
          const uploaded = await supplierPaymentsService.addAttachments(payment.id, pendingFiles);
          return { ...payment, attachments: uploaded };
        } catch (attErr) {
          toast.warning(
            attErr instanceof ApiClientError
              ? `Payment saved, but attachment upload failed: ${attErr.message}`
              : "Payment saved, but attachment upload failed",
          );
        }
      }
      return payment;
    },
    onSuccess: (payment) => {
      toast.success(
        `Voucher ${payment.voucherNo} saved (${payment.allocations.length} receive${payment.allocations.length > 1 ? "s" : ""})`,
      );
      setPendingFiles([]);
      void queryClient.invalidateQueries({ queryKey: ["supplier-payments"] });
      void queryClient.invalidateQueries({ queryKey: ["purchases"] });
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-ledger"] });
      onSuccess?.(payment);
      onClose();
    },
    onError: (err) => {
      setIdempotencyKey(generateUUID());
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save payment voucher");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      toast.error("Please select a supplier");
      return;
    }
    if (selectedRows.length === 0) {
      toast.error("Select at least one unpaid receive");
      return;
    }
    if (hasInvalidRow || totalPayAmount <= 0) {
      toast.error("Ensure each selected receive has a valid pay amount within its due balance");
      return;
    }
    payMutation.mutate();
  };

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title="Pay Supplier (Single or Multi-Receive Voucher)"
      subtitle="Select one or multiple unpaid stock-in receives to generate one combined payment voucher"
      maxWidthClass="max-w-5xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid sm:grid-cols-2 gap-3.5">
          <FieldWrapper label="Supplier" required>
            <SearchableSelect
              options={supplierOptions}
              value={supplierId}
              onSearchChange={setSupplierSearch}
              onChange={(nextId) => {
                setSupplierId(nextId);
                setOverrides({});
                setLumpSumInput("");
                setIdempotencyKey(generateUUID());
              }}
              placeholder="Select supplier to pay..."
              searchPlaceholder="Search supplier name or phone..."
              ariaLabel="Select supplier"
            />
          </FieldWrapper>

          <FieldWrapper label="Payment Method" htmlFor="sp-method" required>
            <Select
              id="sp-method"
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
        </div>

        {supplierId && (
          <div className="space-y-2.5 rounded-xl border border-border bg-secondary/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-foreground">
                  Unpaid Receives ({unpaidReceives.length})
                </span>
                {ledgerQuery.data?.supplier && (
                  <Badge variant="amber">
                    Total Payable: {formatCurrency(ledgerQuery.data.supplier.currentPayable)}
                  </Badge>
                )}
              </div>

              {unpaidReceives.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={lumpSumInput}
                      onChange={(e) => setLumpSumInput(e.target.value)}
                      placeholder="Lump sum ৳"
                      className="h-7 w-28 text-[11px]"
                      aria-label="Lump sum amount"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={handleDistributeLumpSum}
                    >
                      <Sparkles className="size-3" />
                      Auto-Split
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => handleSelectAll(true)}
                  >
                    <CheckSquare className="size-3" />
                    All
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => handleSelectAll(false)}
                  >
                    <Square className="size-3" />
                    None
                  </Button>
                </div>
              )}
            </div>

            {ledgerQuery.isLoading ? (
              <p className="text-muted-foreground py-4 text-center">Loading unpaid receives...</p>
            ) : unpaidReceives.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center">
                No unpaid stock-in receives found for this supplier.
              </p>
            ) : (
              <div className="max-h-60 overflow-y-auto rounded-lg border border-border bg-card">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-muted/95 text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <tr>
                      <th className="py-2 px-2.5 w-8">Pick</th>
                      <th className="py-2 px-2.5">Receive No</th>
                      <th className="py-2 px-2.5">Date</th>
                      <th className="py-2 px-2.5 text-right">Due</th>
                      <th className="py-2 px-2.5 text-right w-36">Pay Amount (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {resolvedRows.map((row) => (
                      <tr
                        key={row.id}
                        className={row.checked ? "bg-primary/[0.04]" : "opacity-65"}
                      >
                        <td className="py-2 px-2.5">
                          <input
                            type="checkbox"
                            checked={row.checked}
                            aria-label={`Select ${row.purchaseNo}`}
                            onChange={(e) =>
                              rotateKeyAndSetOverrides((prev) => ({
                                ...prev,
                                [row.id]: {
                                  checked: e.target.checked,
                                  amount: prev[row.id]?.amount ?? Number(row.dueAmount).toFixed(2),
                                },
                              }))
                            }
                            className="size-3.5 rounded border-border accent-primary cursor-pointer"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <span className="font-mono font-bold text-primary">{row.purchaseNo}</span>
                          {row.supplierInvoiceNo && (
                            <span className="block text-[10px] text-muted-foreground">
                              Inv: {row.supplierInvoiceNo}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-muted-foreground">{row.purchaseDate}</td>
                        <td className="py-2 px-2.5 text-right tabular-nums font-medium">
                          {formatCurrency(row.dueAmount)}
                        </td>
                        <td className="py-2 px-2.5 text-right">
                          <div className="space-y-1">
                            <Input
                              type="number"
                              step="0.01"
                              min="0.01"
                              max={row.dueNum}
                              disabled={!row.checked}
                              value={row.amountStr}
                              onChange={(e) =>
                                rotateKeyAndSetOverrides((prev) => ({
                                  ...prev,
                                  [row.id]: {
                                    checked: true,
                                    amount: e.target.value,
                                  },
                                }))
                              }
                              className={`h-7 text-right tabular-nums ${
                                row.isInvalid ? "border-destructive text-destructive" : ""
                              }`}
                            />
                            {row.checked && !row.isInvalid && (
                              <div className="flex items-center justify-end gap-1 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    rotateKeyAndSetOverrides((prev) => ({
                                      ...prev,
                                      [row.id]: {
                                        checked: true,
                                        amount: (row.dueNum * 0.5).toFixed(2),
                                      },
                                    }))
                                  }
                                  className="px-1.5 py-0.5 rounded bg-secondary hover:bg-secondary/80 font-semibold text-foreground"
                                >
                                  50%
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    rotateKeyAndSetOverrides((prev) => ({
                                      ...prev,
                                      [row.id]: {
                                        checked: true,
                                        amount: row.dueNum.toFixed(2),
                                      },
                                    }))
                                  }
                                  className="px-1.5 py-0.5 rounded bg-secondary hover:bg-secondary/80 font-semibold text-foreground"
                                >
                                  Full
                                </button>
                                <span
                                  className={
                                    row.amountNum >= row.dueNum - 0.005
                                      ? "font-bold text-emerald-600 dark:text-emerald-400"
                                      : "font-bold text-amber-600 dark:text-amber-400"
                                  }
                                >
                                  {row.amountNum >= row.dueNum - 0.005
                                    ? "FULL"
                                    : `PARTIAL · Left ${formatCurrency(Math.max(0, row.dueNum - row.amountNum))}`}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3.5">
          <FieldWrapper label="Reference / Trx ID" htmlFor="sp-ref">
            <Input
              id="sp-ref"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="bKash TrxID, cheque no, bank slip..."
            />
          </FieldWrapper>

          <FieldWrapper label="Notes" htmlFor="sp-notes">
            <Textarea
              id="sp-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment remark"
              className="min-h-9"
            />
          </FieldWrapper>
        </div>

        {/* Multi-file Payment Slip / Receipt Attachments */}
        <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Paperclip className="size-3.5 text-primary" />
              Payment Attachments (Multiple — Bank Slip, bKash/Nagad Screenshot, Cheque, PDF)
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-3" />
              Add Files
            </Button>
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
                  <span className="max-w-[180px] truncate font-medium text-foreground">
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
              Optional: Attach one or multiple payment slips, screenshots, or PDFs.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <div>
            <p className="text-[11px] text-muted-foreground">
              Paying {selectedRows.length} receive{selectedRows.length === 1 ? "" : "s"} in 1 voucher
            </p>
            <p className="text-base font-extrabold tabular-nums text-primary">
              Total Voucher: {formatCurrency(totalPayAmount)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={payMutation.isPending}
              disabled={!supplierId || selectedRows.length === 0 || hasInvalidRow}
            >
              <Banknote className="size-3.5" />
              Confirm Payment
            </Button>
          </div>
        </div>
      </form>
    </NativeModal>
  );
}
