"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Eye, EyeOff, FileDown, Lock, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Textarea } from "@/components/ui/FormField";
import { ClassicInvoicePaper } from "@/components/shared/ClassicInvoicePaper";
import { NativeModal } from "@/components/shared/NativeModal";
import { formatCurrency, formatDateTime, printDocument } from "@/lib/utils";
import { supplierPaymentsService } from "@/services";
import { ApiClientError } from "@/services/apiClient";

export interface VoucherDetailModalProps {
  paymentId: string | null;
  canVoid: boolean;
  onClose: () => void;
  onOpenPurchase?: (purchaseId: string) => void;
}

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
            <ClassicInvoicePaper
              documentTitle="PAYMENT VOUCHER"
              metaRows={[
                { label: "DATE", value: formatDateTime(detail.paidAt) },
                { label: "VOUCHER #", value: detail.voucherNo },
                { label: "METHOD", value: detail.paymentMethod },
                { label: "STATUS", value: detail.status, highlight: true },
              ]}
              partyTitle="PAID TO (SUPPLIER)"
              partyLines={[
                { text: detail.supplierName, bold: true },
                ...(detail.supplierCompany ? [{ text: detail.supplierCompany }] : []),
                { text: `Paid By: ${detail.paidByName}`, muted: true },
                ...(detail.referenceNo ? [{ text: `Ref: ${detail.referenceNo}`, muted: true }] : []),
              ]}
              voidBanner={
                detail.status === "VOIDED"
                  ? `VOIDED (${formatDateTime(detail.voidedAt)}): ${detail.voidReason || "—"}`
                  : null
              }
              columns={[
                {
                  key: "idx",
                  header: "#",
                  widthClass: "w-10",
                  align: "center",
                  render: (_a, idx) => <span className="font-mono text-slate-500">{idx + 1}</span>,
                },
                {
                  key: "receive",
                  header: "Settled Receive #",
                  render: (a) =>
                    onOpenPurchase ? (
                      <button
                        type="button"
                        onClick={() => onOpenPurchase(a.purchaseId)}
                        className="font-mono font-bold text-[#334982] hover:underline print:text-slate-900 print:no-underline text-left"
                      >
                        {a.purchaseNo}
                        {a.supplierInvoiceNo ? ` (Inv: ${a.supplierInvoiceNo})` : ""}
                      </button>
                    ) : (
                      <span className="font-mono font-semibold">
                        {a.purchaseNo}
                        {a.supplierInvoiceNo ? ` (Inv: ${a.supplierInvoiceNo})` : ""}
                      </span>
                    ),
                },
                {
                  key: "date",
                  header: "Receive Date",
                  render: (a) => <span className="font-mono text-slate-600">{a.purchaseDate}</span>,
                },
                {
                  key: "total",
                  header: "Receive Total",
                  align: "right",
                  render: (a) => <span className="font-mono">{formatCurrency(a.purchaseTotal)}</span>,
                },
                {
                  key: "allocated",
                  header: "Paid in Voucher",
                  align: "right",
                  render: (a) => (
                    <span className="font-mono font-bold text-slate-900">
                      {formatCurrency(a.allocatedAmount)}
                    </span>
                  ),
                },
                {
                  key: "dueAfter",
                  header: "Balance Due",
                  align: "right",
                  render: (a) => <span className="font-mono">{formatCurrency(a.purchaseDueAfter)}</span>,
                },
              ]}
              rows={detail.allocations}
              rowKey={(a) => a.id}
              commentsTitle="OTHER COMMENTS"
              commentsContent={
                <>
                  {detail.notes ? (
                    <p className="whitespace-pre-line">{detail.notes}</p>
                  ) : (
                    <p className="text-slate-500">
                      1. Settled {detail.allocations.length} stock-in receive(s) via{" "}
                      {detail.paymentMethod}.
                    </p>
                  )}
                </>
              }
              totals={[
                { label: "Method", value: detail.paymentMethod },
                {
                  label: "TOTAL PAID",
                  value: formatCurrency(detail.amount),
                  isTotal: true,
                },
              ]}
              leftSignatureLabel="Supplier Signature"
              rightSignatureLabel="Authorized Signature"
            />

            <div className="no-print flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-border">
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
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => printDocument(`Voucher-${detail.voucherNo}`)}
                >
                  <FileDown className="size-3.5" />
                  Save PDF
                </Button>
                <Button
                  size="sm"
                  onClick={() => printDocument(`Voucher-${detail.voucherNo}`)}
                >
                  <Printer className="size-3.5" />
                  Print Voucher
                </Button>
                <Button variant="outline" size="sm" onClick={onClose}>
                  Close
                </Button>
              </div>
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
