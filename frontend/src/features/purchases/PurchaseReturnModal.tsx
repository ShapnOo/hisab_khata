"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input } from "@/components/ui/FormField";
import { NativeModal } from "@/components/shared/NativeModal";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { formatCurrency } from "@/lib/utils";
import { ApiClientError } from "@/services/apiClient";
import { purchasesService } from "@/services/purchases.service";

interface PurchaseReturnModalProps {
  open: boolean;
  initialPurchaseId?: string | null;
  onClose: () => void;
  onReturned?: () => void;
}

export function PurchaseReturnModal({
  open,
  initialPurchaseId = null,
  onClose,
  onReturned,
}: PurchaseReturnModalProps) {
  const queryClient = useQueryClient();
  const [pickedPurchaseId, setPickedPurchaseId] = useState("");
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("Damaged / returned to supplier");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activePurchaseId = initialPurchaseId || pickedPurchaseId;

  const { data: recentPurchasesRes } = useQuery({
    queryKey: ["return-picker-purchases", purchaseSearch],
    queryFn: () =>
      purchasesService.list({
        status: "COMPLETED",
        search: purchaseSearch || undefined,
        limit: 100,
      }),
    enabled: open && !initialPurchaseId,
  });

  const { data: purchaseDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["purchase-detail", activePurchaseId],
    queryFn: () => purchasesService.getById(activePurchaseId!),
    enabled: open && Boolean(activePurchaseId),
  });

  const completedPurchases = useMemo(
    () => recentPurchasesRes?.data ?? [],
    [recentPurchasesRes],
  );

  const totalReturnValue = useMemo(() => {
    if (!purchaseDetail) return 0;
    return purchaseDetail.items.reduce((sum, item) => {
      const rq = returnQtys[item.id] ?? 0;
      return sum + rq * Number(item.unitCost);
    }, 0);
  }, [purchaseDetail, returnQtys]);

  const selectedItemsPayload = useMemo(() => {
    if (!purchaseDetail) return [];
    return purchaseDetail.items
      .map((item) => ({
        purchaseItemId: item.id,
        returnQty: returnQtys[item.id] ?? 0,
      }))
      .filter((x) => x.returnQty > 0);
  }, [purchaseDetail, returnQtys]);

  const returnMutation = useMutation({
    mutationFn: async () => {
      if (!activePurchaseId) throw new Error("Select a stock-in receive first");
      return purchasesService.returnPurchase(activePurchaseId, {
        reason: reason.trim(),
        items: selectedItemsPayload,
      });
    },
    onSuccess: async (updated) => {
      toast.success(`Stock return processed on ${updated.purchaseNo}`);
      setReturnQtys({});
      setErrorMsg(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["purchase-detail", activePurchaseId] }),
        queryClient.invalidateQueries({ queryKey: ["purchases"] }),
        queryClient.invalidateQueries({ queryKey: ["return-picker-purchases"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["pos-products"] }),
        queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
        queryClient.invalidateQueries({ queryKey: ["supplier-payments"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["business-reports"] }),
      ]);
      onReturned?.();
      onClose();
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Failed to process stock return");
    },
  });

  const handleSelectAll = () => {
    if (!purchaseDetail) return;
    const next: Record<string, number> = {};
    for (const item of purchaseDetail.items) {
      const bought = Number(item.qty);
      const inStock = item.currentStock !== undefined ? Number(item.currentStock) : bought;
      next[item.id] = Math.max(0, Math.min(bought, inStock));
    }
    setReturnQtys(next);
  };

  const handleClose = () => {
    setPickedPurchaseId("");
    setReturnQtys({});
    setErrorMsg(null);
    onClose();
  };

  const dueNum = purchaseDetail ? Number(purchaseDetail.dueAmount) : 0;
  const payableReduction = Math.min(dueNum, totalReturnValue);
  const cashRefund = Math.max(0, totalReturnValue - payableReduction);

  return (
    <NativeModal
      open={open}
      onClose={handleClose}
      title="Stock Return to Supplier"
      subtitle="Return received stock to supplier, recalculate weighted average cost, and reduce supplier payable."
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4 min-h-[460px]">
        {!initialPurchaseId && (
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Search className="size-3.5" /> Find Stock-In Receive (Receive No / Supplier)
            </label>
            <SearchableSelect
              value={pickedPurchaseId}
              onSearchChange={setPurchaseSearch}
              onChange={(val) => {
                setPickedPurchaseId(val);
                setReturnQtys({});
                setErrorMsg(null);
              }}
              placeholder="Select completed stock-in receive..."
              options={completedPurchases.map((p) => ({
                value: p.id,
                label: `${p.purchaseNo} — ${p.supplierName}`,
                sublabel: `${p.purchaseDate} · ${formatCurrency(p.totalAmount)} · ${p.paymentStatus}`,
              }))}
            />
          </div>
        )}

        {activePurchaseId && detailLoading && (
          <div className="py-10 text-center text-xs text-muted-foreground">
            Loading receive items...
          </div>
        )}

        {purchaseDetail && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-primary">{purchaseDetail.purchaseNo}</span>
                  <Badge variant={purchaseDetail.paymentStatus === "PAID" ? "success" : "warning"}>
                    {purchaseDetail.paymentStatus}
                  </Badge>
                </div>
                <div className="mt-0.5 text-muted-foreground">
                  {purchaseDetail.supplierName} · Date: {purchaseDetail.purchaseDate}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-muted-foreground">Bill / Payable Due</div>
                  <div className="font-mono font-bold">
                    {formatCurrency(purchaseDetail.totalAmount)} /{" "}
                    <span className="text-amber-600 dark:text-amber-400">
                      {formatCurrency(purchaseDetail.dueAmount)}
                    </span>
                  </div>
                </div>
                <Button type="button" variant="outline" size="xs" onClick={handleSelectAll}>
                  Return Max Available
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border/70">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border/70 bg-muted/40 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-right">Received</th>
                    <th className="px-3 py-2.5 text-right">In Stock</th>
                    <th className="px-3 py-2.5 text-right">Unit Cost</th>
                    <th className="px-3 py-2.5 text-right">Return Qty</th>
                    <th className="px-3.5 py-2.5 text-right">Return Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {purchaseDetail.items.map((item) => {
                    const boughtQty = Number(item.qty);
                    const inStock =
                      item.currentStock !== undefined ? Number(item.currentStock) : boughtQty;
                    const maxReturnable = Math.max(0, Math.min(boughtQty, inStock));
                    const currentRet = returnQtys[item.id] ?? 0;
                    const lineRetVal = currentRet * Number(item.unitCost);

                    return (
                      <tr key={item.id}>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-foreground">{item.productName}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {item.productSku}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {boughtQty} {item.unitLabel}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                          {inStock} {item.unitLabel}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {formatCurrency(item.unitCost)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={0}
                              max={maxReturnable}
                              step="any"
                              value={currentRet}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                const clamped = Number.isFinite(raw)
                                  ? Math.max(0, Math.min(maxReturnable, raw))
                                  : 0;
                                setReturnQtys((prev) => ({ ...prev, [item.id]: clamped }));
                              }}
                              className="h-8 w-24 text-right font-mono text-xs"
                            />
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold">
                          {formatCurrency(lineRetVal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <FieldWrapper label="Return Reason" required>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Damaged batch, wrong specification, supplier buyback"
                className="text-xs"
              />
            </FieldWrapper>

            <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Total Stock Return Value</span>
                <span className="font-mono text-sm font-extrabold text-primary">
                  {formatCurrency(totalReturnValue)}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Supplier Payable Due Reduction</span>
                <span className="font-mono font-semibold">{formatCurrency(payableReduction)}</span>
              </div>
              {cashRefund > 0 && (
                <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Supplier Cash Refund / Paid Adjustment</span>
                  <span className="font-mono font-bold">{formatCurrency(cashRefund)}</span>
                </div>
              )}
            </div>
          </>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={
              !purchaseDetail ||
              selectedItemsPayload.length === 0 ||
              reason.trim().length < 2 ||
              returnMutation.isPending
            }
            onClick={() => {
              setErrorMsg(null);
              returnMutation.mutate();
            }}
          >
            <RotateCcw className="size-3.5" />
            {returnMutation.isPending ? "Processing Return..." : "Confirm Stock Return"}
          </Button>
        </div>
      </div>
    </NativeModal>
  );
}
