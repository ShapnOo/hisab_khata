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
import { customerPaymentsService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { CustomerPaymentDetail } from "@/types/api";

export interface CustomerReceiptModalProps {
  paymentId: string | null;
  canVoid: boolean;
  onClose: () => void;
}

type AllocationRow = CustomerPaymentDetail["allocations"][number];

export function CustomerReceiptModal({
  paymentId,
  canVoid,
  onClose,
}: CustomerReceiptModalProps) {
  const queryClient = useQueryClient();
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidPassword, setVoidPassword] = useState("");
  const [showVoidPassword, setShowVoidPassword] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["customer-payment-detail", paymentId],
    queryFn: () => customerPaymentsService.getById(paymentId!),
    enabled: Boolean(paymentId),
  });

  const voidMutation = useMutation({
    mutationFn: () =>
      customerPaymentsService.void(paymentId!, voidReason.trim(), voidPassword),
    onSuccess: (updated) => {
      toast.success(`Receipt ${updated.receiptNo} voided and customer due restored`);
      setVoidDialogOpen(false);
      setVoidReason("");
      setVoidPassword("");
      setVoidError(null);
      void queryClient.invalidateQueries({ queryKey: ["customer-payments"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-payment-detail", paymentId] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-ledger"] });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.message : "Failed to void receipt";
      setVoidError(msg);
      toast.error(msg);
    },
  });

  const detail = detailQuery.data;

  const allocationColumns: DataTableColumn<AllocationRow>[] = [
    {
      key: "inv",
      header: "Invoice No",
      render: (a) => (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="font-mono font-bold text-primary">{a.invoiceNo}</span>
          <Badge variant="neutral">{a.defaultSaleMode}</Badge>
        </div>
      ),
    },
    {
      key: "total",
      header: "Invoice Total",
      align: "right",
      render: (a) => <span className="tabular-nums whitespace-nowrap">{formatCurrency(a.saleTotal)}</span>,
    },
    {
      key: "collected",
      header: "Collected",
      align: "right",
      render: (a) => (
        <span className="tabular-nums whitespace-nowrap font-bold text-emerald-600 dark:text-emerald-400">
          {formatCurrency(a.allocatedAmount)}
        </span>
      ),
    },
    {
      key: "dueAfter",
      header: "Current Due",
      align: "right",
      render: (a) => (
        <span className="tabular-nums whitespace-nowrap text-muted-foreground">
          {formatCurrency(a.saleDueAfter)}
        </span>
      ),
    },
  ];

  return (
    <>
      <NativeModal
        open={Boolean(paymentId)}
        onClose={onClose}
        title={detail ? `Baki Receipt ${detail.receiptNo}` : "Baki Collection Receipt"}
        subtitle={
          detail
            ? `${detail.customerName} · ${formatDateTime(detail.paidAt)}`
            : "Loading receipt details"
        }
        maxWidthClass="max-w-5xl"
      >
        {detailQuery.isLoading ? (
          <p className="text-xs text-muted-foreground py-8 text-center">Loading receipt...</p>
        ) : detail ? (
          <div className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-3 gap-3">
              <Card>
                <CardContent className="pt-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Customer
                  </p>
                  <p className="font-bold text-sm text-foreground">{detail.customerName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {detail.customerPhone || detail.customerType}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Total Collected
                  </p>
                  <p className="text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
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
                    Breakdown &amp; Audit
                  </p>
                  <p className="text-[11px] text-foreground">
                    Opening/General: {formatCurrency(detail.generalCollectedAmount)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    By {detail.receivedByName} · Ref: {detail.referenceNo || "—"}
                  </p>
                </CardContent>
              </Card>
            </div>

            {detail.status === "VOIDED" && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-destructive">
                <p className="font-bold">Receipt Voided ({formatDateTime(detail.voidedAt)})</p>
                <p className="text-[11px] mt-0.5">Reason: {detail.voidReason || "—"}</p>
              </div>
            )}

            {detail.notes && (
              <div className="rounded-xl border border-border bg-secondary/20 px-3.5 py-2.5">
                <span className="font-bold text-muted-foreground">Notes: </span>
                <span className="text-foreground">{detail.notes}</span>
              </div>
            )}

            {detail.allocations.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-bold text-foreground">
                  Settled Sales Invoices ({detail.allocations.length})
                </h4>
                <DataTable
                  ariaLabel="Receipt invoice allocations"
                  columns={allocationColumns}
                  rows={detail.allocations}
                  rowKey={(a) => a.id}
                />
              </div>
            )}

            <div className="flex justify-between items-center pt-2 border-t border-border">
              {canVoid && detail.status === "COMPLETED" ? (
                <Button
                  variant="destructiveSoft"
                  size="sm"
                  onClick={() => setVoidDialogOpen(true)}
                >
                  <Ban className="size-3.5" />
                  Void Baki Receipt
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
          <p className="text-xs text-destructive py-4">Unable to load Baki receipt details.</p>
        )}
      </NativeModal>

      {voidDialogOpen && detail && (
        <NativeModal
          open={voidDialogOpen}
          onClose={() => setVoidDialogOpen(false)}
          title={`Void Receipt ${detail.receiptNo}`}
          subtitle="Restores the collected amount back into the customer's Baki balance"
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

            <FieldWrapper label="Reason for Voiding" htmlFor="void-receipt-reason" required>
              <Textarea
                id="void-receipt-reason"
                required
                autoFocus
                minLength={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Wrong customer picked or payment bounced"
              />
            </FieldWrapper>

            <FieldWrapper label="Account Password" htmlFor="void-receipt-password" required>
              <Input
                id="void-receipt-password"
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
