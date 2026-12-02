"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckSquare, Sparkles, Square, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { NativeModal } from "@/components/shared/NativeModal";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { formatCurrency } from "@/lib/utils";
import { customerPaymentsService, customersService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { CustomerPaymentDetail, PaymentMethod } from "@/types/api";

export interface CollectBakiModalProps {
  open: boolean;
  initialCustomerId?: string;
  initialSaleIds?: string[];
  onClose: () => void;
  onSuccess?: (receipt: CustomerPaymentDetail) => void;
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

export function CollectBakiModal({
  open,
  initialCustomerId = "",
  initialSaleIds = [],
  onClose,
  onSuccess,
}: CollectBakiModalProps) {
  const queryClient = useQueryClient();

  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [customerSearch, setCustomerSearch] = useState("");
  const [generalOverride, setGeneralOverride] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, RowOverride>>({});
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const customersQuery = useQuery({
    queryKey: ["customers", "baki-collect-select", customerSearch],
    queryFn: () =>
      customersService.list({
        limit: 100,
        search: customerSearch || undefined,
        activeOnly: true,
      }),
    enabled: open,
  });

  const ledgerQuery = useQuery({
    queryKey: ["customer-ledger", customerId],
    queryFn: () => customersService.getLedger(customerId),
    enabled: open && Boolean(customerId),
  });

  const customerOptions = useMemo(
    () =>
      (customersQuery.data?.data ?? [])
        .filter((c) => !c.isWalkIn)
        .map((c) => ({
          value: c.id,
          label: c.name,
          sublabel: c.phone ?? c.customerType,
          badge: Number(c.currentDue) > 0 ? `Baki ${formatCurrency(c.currentDue)}` : undefined,
        })),
    [customersQuery.data],
  );

  const ledger = ledgerQuery.data;
  const unallocatedDue = Number(ledger?.unallocatedDue ?? 0);
  const unpaidSales = useMemo(() => ledger?.unpaidSales ?? [], [ledger]);

  const hasInitialSaleFilter =
    Boolean(initialCustomerId) &&
    customerId === initialCustomerId &&
    initialSaleIds.length > 0;

  const defaultGeneralStr =
    !hasInitialSaleFilter && unallocatedDue > 0 ? unallocatedDue.toFixed(2) : "0";
  const generalAmountStr = generalOverride ?? defaultGeneralStr;
  const generalAmountNum = Math.max(0, Number(generalAmountStr) || 0);
  const isGeneralInvalid =
    (generalAmountStr !== "" && !Number.isFinite(Number(generalAmountStr))) ||
    generalAmountNum > unallocatedDue + 0.005;

  const resolvedSales = useMemo(
    () =>
      unpaidSales.map((s) => {
        const override = overrides[s.id];
        const defaultChecked = hasInitialSaleFilter ? initialSaleIds.includes(s.id) : true;
        const checked = override?.checked ?? defaultChecked;
        const amountStr = override?.amount ?? Number(s.dueAmount).toFixed(2);
        const amountNum = Number(amountStr);
        const dueNum = Number(s.dueAmount);
        const isInvalid =
          checked && (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > dueNum + 0.005);

        return {
          ...s,
          checked,
          amountStr,
          amountNum: Number.isFinite(amountNum) ? amountNum : 0,
          dueNum,
          isInvalid,
        };
      }),
    [unpaidSales, overrides, hasInitialSaleFilter, initialSaleIds],
  );

  const selectedSales = resolvedSales.filter((s) => s.checked);
  const invoiceCollectTotal = selectedSales.reduce((sum, s) => sum + Math.max(0, s.amountNum), 0);
  const totalReceiptAmount = generalAmountNum + invoiceCollectTotal;
  const hasInvalidRow = selectedSales.some((s) => s.isInvalid) || isGeneralInvalid;

  const rotateAndUpdateOverrides = (
    updater: (prev: Record<string, RowOverride>) => Record<string, RowOverride>,
  ) => {
    setIdempotencyKey(crypto.randomUUID());
    setOverrides(updater);
  };

  const collectMutation = useMutation({
    mutationFn: () =>
      customerPaymentsService.collect(
        {
          customerId,
          paymentMethod,
          referenceNo: referenceNo.trim() || null,
          notes: notes.trim() || null,
          generalAmount: Number(generalAmountNum.toFixed(2)),
          allocations: selectedSales.map((s) => ({
            saleId: s.id,
            amount: Number(s.amountNum.toFixed(2)),
          })),
        },
        idempotencyKey,
      ),
    onSuccess: (receipt) => {
      toast.success(`Baki receipt ${receipt.receiptNo} saved (${formatCurrency(receipt.amount)})`);
      void queryClient.invalidateQueries({ queryKey: ["customer-payments"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-ledger"] });
      onSuccess?.(receipt);
      onClose();
    },
    onError: (err) => {
      setIdempotencyKey(crypto.randomUUID());
      toast.error(err instanceof ApiClientError ? err.message : "Failed to collect Baki");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      toast.error("Please select a customer");
      return;
    }
    if (hasInvalidRow || totalReceiptAmount <= 0) {
      toast.error("Enter a valid positive Baki collection amount within the customer's due balance");
      return;
    }
    collectMutation.mutate();
  };

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title="Collect Customer Baki Payment"
      subtitle="Accept full or partial Baki payment against opening due and/or unpaid sales invoices"
      maxWidthClass="max-w-5xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid sm:grid-cols-2 gap-3.5">
          <FieldWrapper label="Customer" required>
            <SearchableSelect
              options={customerOptions}
              value={customerId}
              onSearchChange={setCustomerSearch}
              onChange={(nextId) => {
                setCustomerId(nextId);
                setGeneralOverride(null);
                setOverrides({});
                setIdempotencyKey(crypto.randomUUID());
              }}
              placeholder="Select customer..."
              searchPlaceholder="Search customer name or phone..."
              ariaLabel="Select customer"
            />
          </FieldWrapper>

          <FieldWrapper label="Collection Method" htmlFor="cp-method" required>
            <Select
              id="cp-method"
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

        {customerId && ledger && (
          <div className="space-y-3">
            {/* Opening / General Khata Due Box */}
            <div className="rounded-xl border border-border bg-secondary/20 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-foreground">Opening / General Khata Baki</span>
                  <p className="text-[10px] text-muted-foreground">
                    Non-invoice balance due: {formatCurrency(unallocatedDue)} · Total Customer Due:{" "}
                    {formatCurrency(ledger.customer.currentDue)}
                  </p>
                </div>

                {unallocatedDue > 0 && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setIdempotencyKey(crypto.randomUUID());
                        setGeneralOverride((unallocatedDue * 0.5).toFixed(2));
                      }}
                    >
                      50%
                    </Button>
                    <Button
                      type="button"
                      variant="soft"
                      size="xs"
                      onClick={() => {
                        setIdempotencyKey(crypto.randomUUID());
                        setGeneralOverride(unallocatedDue.toFixed(2));
                      }}
                    >
                      <Sparkles className="size-3" />
                      Full ({formatCurrency(unallocatedDue)})
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setIdempotencyKey(crypto.randomUUID());
                        setGeneralOverride("0");
                      }}
                    >
                      0
                    </Button>
                  </div>
                )}
              </div>

              {unallocatedDue > 0 ? (
                <FieldWrapper
                  label="Collect General Baki (৳)"
                  htmlFor="cp-general-amount"
                  error={
                    isGeneralInvalid
                      ? `Must be between ৳0 and ${formatCurrency(unallocatedDue)}`
                      : undefined
                  }
                >
                  <Input
                    id="cp-general-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    max={unallocatedDue}
                    value={generalAmountStr}
                    onChange={(e) => {
                      setIdempotencyKey(crypto.randomUUID());
                      setGeneralOverride(e.target.value);
                    }}
                    className="text-right tabular-nums font-bold"
                  />
                </FieldWrapper>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  No opening/general Khata balance remaining.
                </p>
              )}
            </div>

            {/* Unpaid Sales Invoices (if any exist) */}
            {unpaidSales.length > 0 && (
              <div className="space-y-2 rounded-xl border border-border bg-secondary/20 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-foreground">
                    Unpaid Sales Invoices ({unpaidSales.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() =>
                        rotateAndUpdateOverrides(() => {
                          const next: Record<string, RowOverride> = {};
                          for (const s of unpaidSales) {
                            next[s.id] = { checked: true, amount: Number(s.dueAmount).toFixed(2) };
                          }
                          return next;
                        })
                      }
                    >
                      <CheckSquare className="size-3" />
                      All
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() =>
                        rotateAndUpdateOverrides(() => {
                          const next: Record<string, RowOverride> = {};
                          for (const s of unpaidSales) {
                            next[s.id] = { checked: false, amount: Number(s.dueAmount).toFixed(2) };
                          }
                          return next;
                        })
                      }
                    >
                      <Square className="size-3" />
                      None
                    </Button>
                  </div>
                </div>

                <div className="max-h-52 overflow-y-auto rounded-lg border border-border bg-card">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-muted/95 text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
                      <tr>
                        <th className="py-2 px-2.5 w-8">Pick</th>
                        <th className="py-2 px-2.5">Invoice</th>
                        <th className="py-2 px-2.5 text-right">Due</th>
                        <th className="py-2 px-2.5 text-right w-40">Collect (৳)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {resolvedSales.map((row) => (
                        <tr
                          key={row.id}
                          className={row.checked ? "bg-primary/[0.04]" : "opacity-65"}
                        >
                          <td className="py-2 px-2.5">
                            <input
                              type="checkbox"
                              checked={row.checked}
                              aria-label={`Select ${row.invoiceNo}`}
                              onChange={(e) =>
                                rotateAndUpdateOverrides((prev) => ({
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
                            <span className="font-mono font-bold text-primary">{row.invoiceNo}</span>
                            <Badge variant="neutral" className="ml-1.5">
                              {row.defaultSaleMode}
                            </Badge>
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums font-medium">
                            {formatCurrency(row.dueAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            <Input
                              type="number"
                              step="0.01"
                              min="0.01"
                              max={row.dueNum}
                              disabled={!row.checked}
                              value={row.amountStr}
                              onChange={(e) =>
                                rotateAndUpdateOverrides((prev) => ({
                                  ...prev,
                                  [row.id]: { checked: true, amount: e.target.value },
                                }))
                              }
                              className={`h-7 text-right tabular-nums ${
                                row.isInvalid ? "border-destructive text-destructive" : ""
                              }`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3.5">
          <FieldWrapper label="Reference / Trx ID" htmlFor="cp-ref">
            <Input
              id="cp-ref"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="bKash TrxID, bank ref, slip..."
            />
          </FieldWrapper>

          <FieldWrapper label="Notes" htmlFor="cp-notes">
            <Textarea
              id="cp-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional collection remark"
              className="min-h-9"
            />
          </FieldWrapper>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <div>
            <p className="text-[11px] text-muted-foreground">
              Total Baki Due Remaining After:{" "}
              <span className="font-semibold text-foreground">
                {formatCurrency(
                  Math.max(0, Number(ledger?.customer.currentDue ?? 0) - totalReceiptAmount),
                )}
              </span>
            </p>
            <p className="text-base font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              Total Baki Receipt: {formatCurrency(totalReceiptAmount)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={collectMutation.isPending}
              disabled={!customerId || totalReceiptAmount <= 0 || hasInvalidRow}
            >
              <Wallet className="size-3.5" />
              Save Baki Receipt
            </Button>
          </div>
        </div>
      </form>
    </NativeModal>
  );
}
