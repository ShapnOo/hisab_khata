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
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { ApiClientError } from "@/services/apiClient";
import { salesService } from "@/services/sales.service";

interface SaleReturnModalProps {
  open: boolean;
  initialSaleId?: string | null;
  onClose: () => void;
  onReturned?: () => void;
}

export function SaleReturnModal({
  open,
  initialSaleId = null,
  onClose,
  onReturned,
}: SaleReturnModalProps) {
  const queryClient = useQueryClient();
  const [pickedSaleId, setPickedSaleId] = useState("");
  const [saleSearch, setSaleSearch] = useState("");
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("Customer return");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeSaleId = initialSaleId || pickedSaleId;

  const { data: recentSalesRes } = useQuery({
    queryKey: ["return-picker-sales", saleSearch],
    queryFn: () =>
      salesService.list({
        status: "COMPLETED",
        search: saleSearch || undefined,
        limit: 100,
      }),
    enabled: open && !initialSaleId,
  });

  const { data: saleDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["sale-detail", activeSaleId],
    queryFn: () => salesService.getById(activeSaleId!),
    enabled: open && Boolean(activeSaleId),
  });

  const completedSales = useMemo(() => recentSalesRes?.data ?? [], [recentSalesRes]);

  const totalReturnValue = useMemo(() => {
    if (!saleDetail) return 0;
    return saleDetail.items.reduce((sum, item) => {
      const rq = returnQtys[item.id] ?? 0;
      return sum + rq * Number(item.unitPrice);
    }, 0);
  }, [saleDetail, returnQtys]);

  const selectedItemsPayload = useMemo(() => {
    if (!saleDetail) return [];
    return saleDetail.items
      .map((item) => ({
        saleItemId: item.id,
        returnQty: returnQtys[item.id] ?? 0,
      }))
      .filter((x) => x.returnQty > 0);
  }, [saleDetail, returnQtys]);

  const returnMutation = useMutation({
    mutationFn: async () => {
      if (!activeSaleId) throw new Error("Select an invoice first");
      return salesService.returnSale(activeSaleId, {
        reason: reason.trim(),
        items: selectedItemsPayload,
      });
    },
    onSuccess: async (updated) => {
      toast.success(`Return processed on ${updated.invoiceNo}`);
      setReturnQtys({});
      setErrorMsg(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sale-detail", activeSaleId] }),
        queryClient.invalidateQueries({ queryKey: ["sales"] }),
        queryClient.invalidateQueries({ queryKey: ["return-picker-sales"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["pos-products"] }),
        queryClient.invalidateQueries({ queryKey: ["customers"] }),
        queryClient.invalidateQueries({ queryKey: ["pos-customers"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["profit-variance-report"] }),
      ]);
      onReturned?.();
      onClose();
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Failed to process return");
    },
  });

  const handleSelectAll = () => {
    if (!saleDetail) return;
    const next: Record<string, number> = {};
    for (const item of saleDetail.items) {
      next[item.id] = Number(item.qty);
    }
    setReturnQtys(next);
  };

  const handleClose = () => {
    setPickedSaleId("");
    setReturnQtys({});
    setErrorMsg(null);
    onClose();
  };

  return (
    <NativeModal
      open={open}
      onClose={handleClose}
      title="Return Items by Invoice"
      subtitle="Select an invoice and enter return quantities to restore stock and adjust customer Baki."
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4 min-h-[460px]">
        {!initialSaleId && (
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Search className="size-3.5" /> Find Invoice (Invoice No / Customer)
            </label>
            <SearchableSelect
              value={pickedSaleId}
              onSearchChange={setSaleSearch}
              onChange={(val) => {
                setPickedSaleId(val);
                setReturnQtys({});
                setErrorMsg(null);
              }}
              placeholder="Select completed invoice..."
              options={completedSales.map((s) => ({
                value: s.id,
                label: `${s.invoiceNo} — ${s.customerName}`,
                sublabel: `${formatCurrency(s.totalAmount)} · ${s.paymentStatus}`,
              }))}
            />
          </div>
        )}

        {activeSaleId && detailLoading && (
          <div className="py-10 text-center text-xs text-muted-foreground">
            Loading invoice items...
          </div>
        )}

        {saleDetail && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-primary">{saleDetail.invoiceNo}</span>
                  <Badge variant={saleDetail.paymentStatus === "PAID" ? "success" : "warning"}>
                    {saleDetail.paymentStatus}
                  </Badge>
                </div>
                <div className="mt-0.5 text-muted-foreground">
                  {saleDetail.customerName} · {formatDateTime(saleDetail.createdAt)}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-muted-foreground">Total / Baki Due</div>
                  <div className="font-mono font-bold">
                    {formatCurrency(saleDetail.totalAmount)} /{" "}
                    <span className="text-destructive">{formatCurrency(saleDetail.dueAmount)}</span>
                  </div>
                </div>
                <Button type="button" variant="outline" size="xs" onClick={handleSelectAll}>
                  Return All
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border/70">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border/70 bg-muted/40 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-right">Sold Qty</th>
                    <th className="px-3 py-2.5 text-right">Unit Rate</th>
                    <th className="px-3 py-2.5 text-right">Return Qty</th>
                    <th className="px-3.5 py-2.5 text-right">Return Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {saleDetail.items.map((item) => {
                    const maxQty = Number(item.qty);
                    const currentRet = returnQtys[item.id] ?? 0;
                    const lineRetVal = currentRet * Number(item.unitPrice);

                    return (
                      <tr key={item.id}>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-foreground">{item.productName}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {item.productSku}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {maxQty} {item.unitLabel}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {formatCurrency(item.unitPrice)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={0}
                              max={maxQty}
                              step="any"
                              value={currentRet}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                const clamped = Number.isFinite(raw)
                                  ? Math.max(0, Math.min(maxQty, raw))
                                  : 0;
                                setReturnQtys((prev) => ({ ...prev, [item.id]: clamped }));
                              }}
                              className="h-8 w-20 text-right font-mono"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setReturnQtys((prev) => ({
                                  ...prev,
                                  [item.id]: currentRet === maxQty ? 0 : maxQty,
                                }))
                              }
                              className="rounded border border-border px-1.5 py-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground"
                            >
                              {currentRet === maxQty ? "0" : "Max"}
                            </button>
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-foreground">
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
                placeholder="e.g. Customer changed mind / Defective item"
              />
            </FieldWrapper>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Return Amount (reduces Baki first, remainder refunded)
              </span>
              <span className="font-mono text-lg font-extrabold text-primary">
                {formatCurrency(totalReturnValue)}
              </span>
            </div>
          </>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-border/70 pt-3">
          <Button type="button" variant="outline" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={
              !saleDetail ||
              selectedItemsPayload.length === 0 ||
              reason.trim().length < 3 ||
              returnMutation.isPending
            }
            loading={returnMutation.isPending}
            onClick={() => returnMutation.mutate()}
          >
            <RotateCcw className="size-3.5" />
            Confirm Return
          </Button>
        </div>
      </div>
    </NativeModal>
  );
}
