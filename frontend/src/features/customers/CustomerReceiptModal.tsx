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
import { customerPaymentsService } from "@/services";
import { ApiClientError } from "@/services/apiClient";

export interface CustomerReceiptModalProps {
  paymentId: string | null;
  canVoid: boolean;
  onClose: () => void;
}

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
            <ClassicInvoicePaper
              documentTitle="PAYMENT RECEIPT"
              metaRows={[
                { label: "DATE", value: formatDateTime(detail.paidAt) },
                { label: "RECEIPT #", value: detail.receiptNo },
                { label: "METHOD", value: detail.paymentMethod },
                { label: "STATUS", value: detail.status, highlight: true },
              ]}
              partyTitle="RECEIVED FROM (CUSTOMER)"
              partyLines={[
                { text: detail.customerName, bold: true },
                ...(detail.customerPhone ? [{ text: `Phone: ${detail.customerPhone}` }] : []),
                { text: `Type: ${detail.customerType}`, muted: true },
                { text: `Received By: ${detail.receivedByName}`, muted: true },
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
                  key: "inv",
                  header: "Invoice #",
                  render: (a) => (
                    <span className="font-mono font-bold text-slate-900">
                      {a.invoiceNo} ({a.defaultSaleMode === "BULK" ? "Wholesale" : "Single"})
                    </span>
                  ),
                },
                {
                  key: "total",
                  header: "Invoice Total",
                  align: "right",
                  render: (a) => <span className="font-mono">{formatCurrency(a.saleTotal)}</span>,
                },
                {
                  key: "collected",
                  header: "Collected",
                  align: "right",
                  render: (a) => (
                    <span className="font-mono font-bold text-slate-900">
                      {formatCurrency(a.allocatedAmount)}
                    </span>
                  ),
                },
                {
                  key: "dueAfter",
                  header: "Current Due",
                  align: "right",
                  render: (a) => <span className="font-mono">{formatCurrency(a.saleDueAfter)}</span>,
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
                      1. Received via {detail.paymentMethod}
                      {Number(detail.generalCollectedAmount) > 0
                        ? ` (incl. ${formatCurrency(detail.generalCollectedAmount)} opening/general Baki)`
                        : ""}
                      .
                    </p>
                  )}
                </>
              }
              totals={[
                {
                  label: "Opening / General",
                  value: formatCurrency(detail.generalCollectedAmount),
                },
                {
                  label: "TOTAL COLLECTED",
                  value: formatCurrency(detail.amount),
                  isTotal: true,
                },
              ]}
              leftSignatureLabel="Customer Signature"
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
                  Void Baki Receipt
                </Button>
              ) : (
                <span />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => printDocument(`Receipt-${detail.receiptNo}`)}
                >
                  <FileDown className="size-3.5" />
                  Save PDF
                </Button>
                <Button
                  size="sm"
                  onClick={() => printDocument(`Receipt-${detail.receiptNo}`)}
                >
                  <Printer className="size-3.5" />
                  Print Receipt
                </Button>
                <Button variant="outline" size="sm" onClick={onClose}>
                  Close
                </Button>
              </div>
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
