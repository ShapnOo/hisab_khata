"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Eye, EyeOff, Lock } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { FieldWrapper, Input, Textarea } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { NativeModal } from "@/components/shared/NativeModal";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { supplierPaymentsService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { SupplierPaymentDetail } from "@/types/api";

export interface VoucherDetailModalProps {
  paymentId: string | null;
  canVoid: boolean;
  onClose: () => void;
  onOpenPurchase?: (purchaseId: string) => void;
}

type AllocationRow = SupplierPaymentDetail["allocations"][number];

export function VoucherDetailModal({
  paymentId,
  canVoid,
  onClose,
  onOpenPurchase,
}: VoucherDetailModalProps) {
  const queryClient = useQueryClient();
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidPassword, setVoidPassword] = useState("");
  const [showVoidPassword, setShowVoidPassword] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["supplier-payment-detail", paymentId],
    queryFn: () => supplierPaymentsService.getById(paymentId!),
    enabled: Boolean(paymentId),
  });

  const voidMutation = useMutation({
    mutationFn: () =>
      supplierPaymentsService.void(paymentId!, voidReason.trim(), voidPassword),
    onSuccess: (updated) => {
      toast.success(`Voucher ${updated.voucherNo} voided`);
      setVoidDialogOpen(false);
      setVoidReason("");
      setVoidPassword("");
      setVoidError(null);
      void queryClient.invalidateQueries({ queryKey: ["supplier-payments"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-payment-detail", paymentId] });
      void queryClient.invalidateQueries({ queryKey: ["purchases"] });
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-ledger"] });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.message : "Failed to void voucher";
      setVoidError(msg);
      toast.error(msg);
    },
  });

  const detail = detailQuery.data;

  const allocationColumns: DataTableColumn<AllocationRow>[] = [
    {
      key: "purchaseNo",
      header: "Receive No",
      render: (a) => (
        <div className="whitespace-nowrap">
          <span className="font-mono font-bold text-primary">{a.purchaseNo}</span>
          {a.supplierInvoiceNo && (
            <p className="text-[10px] text-muted-foreground">Inv: {a.supplierInvoiceNo}</p>
          )}
        </div>
      ),
    },
    {
      key: "date",
      header: "Receive Date",
      render: (a) => <span className="text-muted-foreground whitespace-nowrap">{a.purchaseDate}</span>,
    },
    {
      key: "total",
      header: "Receive Total",
      align: "right",
      render: (a) => <span className="tabular-nums whitespace-nowrap">{formatCurrency(a.purchaseTotal)}</span>,
    },
    {
      key: "allocated",
      header: "Paid in Voucher",
      align: "right",
      render: (a) => (
        <span className="tabular-nums whitespace-nowrap font-bold text-emerald-600 dark:text-emerald-400">
          {formatCurrency(a.allocatedAmount)}
        </span>
      ),
    },
    {
      key: "dueAfter",
      header: "Current Receive Due",
      align: "right",
      render: (a) => (
        <span className="tabular-nums whitespace-nowrap text-muted-foreground">
          {formatCurrency(a.purchaseDueAfter)}
        </span>
      ),
    },
  ];

  return (
    <>
      <NativeModal
        open={Boolean(paymentId)}
        onClose={onClose}
        title={detail ? `Payment Voucher ${detail.voucherNo}` : "Payment Voucher"}
        subtitle={
          detail
            ? `${detail.supplierName} · ${formatDateTime(detail.paidAt)}`
            : "Loading payment details"
        }
        maxWidthClass="max-w-5xl"
      >
        {detailQuery.isLoading ? (
          <p className="text-xs text-muted-foreground py-8 text-center">Loading voucher...</p>
        ) : detail ? (
          <div className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-3 gap-3">
              <Card>
                <CardContent className="pt-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Supplier
                  </p>
                  <p className="font-bold text-sm text-foreground">{detail.supplierName}</p>
                  {detail.supplierCompany && (
                    <p className="text-[11px] text-muted-foreground">{detail.supplierCompany}</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Voucher Amount
                  </p>
                  <p className="text-xl font-extrabold tabular-nums text-primary">
                    {formatCurrency(detail.amount)}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="info">{detail.paymentMethod}</Badge>
                    <Badge variant={detail.status === "VOIDED" ? "destructive" : "success"}>
                      {detail.status}
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Audit Metadata
                  </p>
                  <p className="text-foreground font-medium">Paid by {detail.paidByName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Ref: {detail.referenceNo || "—"}
                  </p>
                </CardContent>
              </Card>
            </div>

            {detail.status === "VOIDED" && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-destructive">
                <p className="font-bold">Voucher Voided ({formatDateTime(detail.voidedAt)})</p>
                <p className="text-[11px] mt-0.5">Reason: {detail.voidReason || "—"}</p>
              </div>
            )}

            {detail.notes && (
              <div className="rounded-xl border border-border bg-secondary/20 px-3.5 py-2.5">
                <span className="font-bold text-muted-foreground">Notes: </span>
                <span className="text-foreground">{detail.notes}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <h4 className="font-bold text-foreground">
                Settled Stock-In Receives ({detail.allocations.length})
              </h4>
              <DataTable
                ariaLabel="Voucher allocations"
                columns={allocationColumns}
                rows={detail.allocations}
                rowKey={(a) => a.id}
                onRowClick={onOpenPurchase ? (a) => onOpenPurchase(a.purchaseId) : undefined}
              />
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-border">
              {canVoid && detail.status === "COMPLETED" ? (
                <Button
                  variant="destructiveSoft"
                  size="sm"
                  onClick={() => setVoidDialogOpen(true)}
                >
                  <Ban className="size-3.5" />
                  Void Payment Voucher
                </Button>
              ) : (
                <span />
              )}
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-destructive py-4">Unable to load voucher detail.</p>
        )}
      </NativeModal>

      {voidDialogOpen && detail && (
        <NativeModal
          open={voidDialogOpen}
          onClose={() => setVoidDialogOpen(false)}
          title={`Void Voucher ${detail.voucherNo}`}
          subtitle="Reverses allocated payments back into supplier and receive due balances"
          maxWidthClass="max-w-md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (voidReason.trim().length < 3) {
                toast.error("Please enter at least 3 characters for void reason");
                return;
              }
              if (!voidPassword) {
                setVoidError("Please enter your account password to confirm.");
                return;
              }
              setVoidError(null);
              voidMutation.mutate();
            }}
            className="space-y-3.5 text-xs"
          >
            {voidError && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
              >
                {voidError}
              </div>
            )}

            <FieldWrapper label="Reason for Voiding" htmlFor="void-voucher-reason" required>
              <Textarea
                id="void-voucher-reason"
                required
                autoFocus
                minLength={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Wrong supplier selected or cheque bounced"
              />
            </FieldWrapper>

            <FieldWrapper label="Account Password" htmlFor="void-voucher-password" required>
              <Input
                id="void-voucher-password"
                type={showVoidPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={voidPassword}
                onChange={(e) => setVoidPassword(e.target.value)}
                placeholder="Enter your account password to confirm"
                leftIcon={<Lock className="size-3.5" />}
                rightSlot={
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="size-7 p-0"
                    onClick={() => setShowVoidPassword((v) => !v)}
                    aria-label={showVoidPassword ? "Hide password" : "Show password"}
                  >
                    {showVoidPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  </Button>
                }
              />
            </FieldWrapper>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setVoidDialogOpen(false);
                  setVoidPassword("");
                  setVoidError(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" size="sm" loading={voidMutation.isPending}>
                Confirm Void
              </Button>
            </div>
          </form>
        </NativeModal>
      )}
    </>
  );
}
