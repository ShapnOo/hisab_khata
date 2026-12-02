"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Download,
  FileDown,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { NativeModal } from "@/components/shared/NativeModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Textarea } from "@/components/ui/FormField";
import { formatCurrency, formatDateTime, printDocument } from "@/lib/utils";
import { profitPaymentsService } from "@/services";
import { ApiClientError } from "@/services/apiClient";

export interface ProfitPaymentDetailModalProps {
  paymentId: string | null;
  canVoid: boolean;
  onClose: () => void;
}

export function ProfitPaymentDetailModal({
  paymentId,
  canVoid,
  onClose,
}: ProfitPaymentDetailModalProps) {
  const queryClient = useQueryClient();
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  const detailQuery = useQuery({
    queryKey: ["profit-payment-detail", paymentId],
    queryFn: () => profitPaymentsService.getById(paymentId!),
    enabled: Boolean(paymentId),
  });

  const voidMutation = useMutation({
    mutationFn: () => profitPaymentsService.void(paymentId!, voidReason.trim()),
    onSuccess: (updated) => {
      toast.success(`Profit voucher ${updated.voucherNo} voided`);
      setVoidDialogOpen(false);
      setVoidReason("");
      void queryClient.invalidateQueries({ queryKey: ["profit-payment-detail", paymentId] });
      void queryClient.invalidateQueries({ queryKey: ["profit-payments"] });
      void queryClient.invalidateQueries({ queryKey: ["profit-payable-receives"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to void profit voucher");
    },
  });

  const detail = detailQuery.data;

  return (
    <>
      <NativeModal
        open={Boolean(paymentId)}
        onClose={onClose}
        title={detail ? `Profit Payment · ${detail.voucherNo}` : "Profit Payment Voucher"}
        subtitle={
          detail
            ? `${detail.supplierName ?? "Multiple Suppliers"} · ${detail.paymentMethod}`
            : "Loading voucher..."
        }
        maxWidthClass="max-w-4xl"
      >
        {detailQuery.isLoading ? (
          <div className="space-y-3 py-6">
            <div className="h-16 rounded-lg bg-muted animate-pulse" />
            <div className="h-44 rounded-lg bg-muted animate-pulse" />
          </div>
        ) : detail ? (
          <div className="space-y-4">
            <div className="printable-invoice rounded-lg border border-border bg-card p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                      Hisab Khata · Profit Payment Voucher
                    </span>
                    <Badge variant={detail.status === "COMPLETED" ? "success" : "destructive"}>
                      {detail.status}
                    </Badge>
                  </div>
                  <h2 className="text-lg font-bold text-foreground">{detail.voucherNo}</h2>
                  <p className="text-xs text-muted-foreground">
                    Supplier:{" "}
                    <span className="font-medium text-foreground">
                      {detail.supplierName ?? "Multiple Suppliers"}
                    </span>
                    {detail.supplierCompany ? ` · ${detail.supplierCompany}` : ""}
                  </p>
                </div>

                <div className="text-right text-xs text-muted-foreground space-y-1">
                  <p>
                    Payment Date:{" "}
                    <span className="font-semibold text-foreground">{detail.paymentDate}</span>
                  </p>
                  <p>
                    Method:{" "}
                    <span className="font-semibold text-foreground">{detail.paymentMethod}</span>
                    {detail.referenceNo ? ` · Ref: ${detail.referenceNo}` : ""}
                  </p>
                  <p>
                    Paid By:{" "}
                    <span className="font-medium text-foreground">{detail.paidByName}</span>
                  </p>
                  <p>Recorded: {formatDateTime(detail.createdAt)}</p>
                </div>
              </div>

              {detail.status === "VOIDED" && detail.voidReason && (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  <span className="font-semibold">Voided:</span> {detail.voidReason}
                </div>
              )}

              <div className="overflow-x-auto rounded-md border border-slate-300">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr className="border-b border-slate-300">
                      <th className="border-r border-slate-200 px-3 py-2 text-center w-10">SL</th>
                      <th className="border-r border-slate-200 px-3 py-2 text-left">Receive #</th>
                      <th className="border-r border-slate-200 px-3 py-2 text-left">Challan No &amp; Date</th>
                      <th className="border-r border-slate-200 px-3 py-2 text-left">Supplier</th>
                      <th className="px-3 py-2 text-right">Profit Paid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {detail.allocations.map((a, idx) => (
                      <tr key={a.id}>
                        <td className="border-r border-slate-200 px-3 py-2 text-center text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">{a.purchaseNo}</p>
                          <p className="text-[10px] text-slate-500">{a.purchaseDate}</p>
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 whitespace-nowrap">
                          <p className="font-medium text-slate-900">{a.challanNo || "—"}</p>
                          <p className="text-[10px] text-slate-500">{a.challanDate || "—"}</p>
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 text-slate-800">
                          {a.supplierName}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap text-emerald-700">
                          {formatCurrency(a.allocatedAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                    <tr>
                      <td colSpan={4} className="border-r border-slate-200 px-3 py-2 text-right">
                        Total Profit Paid ({detail.allocations.length} Challans/Receives)
                      </td>
                      <td className="px-3 py-2 text-right text-sm tabular-nums whitespace-nowrap text-primary">
                        {formatCurrency(detail.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {detail.notes && (
                <div className="rounded-md bg-muted/30 px-3 py-2 text-xs">
                  <span className="font-semibold text-foreground">Notes: </span>
                  <span className="text-muted-foreground">{detail.notes}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px] text-muted-foreground">
                <div className="border-t border-border pt-1.5">Paid By ({detail.paidByName})</div>
                <div className="border-t border-border pt-1.5">Received / Approved By</div>
              </div>
            </div>

            {detail.attachments && detail.attachments.length > 0 && (
              <div className="no-print space-y-2 rounded-xl border border-border bg-muted/20 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Paperclip className="size-3.5 text-primary" />
                  Payment Attachments ({detail.attachments.length})
                </p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {detail.attachments.map((att) => {
                    const url = profitPaymentsService.getAttachmentUrl(detail.id, att.id);
                    const isImage = att.mimeType.startsWith("image/");
                    return (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-2 text-xs"
                      >
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex min-w-0 items-center gap-2 hover:underline"
                        >
                          {isImage ? (
                            <ImageIcon className="size-4 shrink-0 text-primary" />
                          ) : (
                            <FileText className="size-4 shrink-0 text-primary" />
                          )}
                          <span className="truncate font-medium text-foreground">
                            {att.originalFilename}
                          </span>
                        </a>
                        <a
                          href={`${url}?download=1`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-border px-2 py-1 text-[11px] hover:bg-muted"
                        >
                          <Download className="size-3" />
                          Download
                        </a>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
              {canVoid && detail.status === "COMPLETED" ? (
                <Button
                  variant="destructiveSoft"
                  size="sm"
                  onClick={() => setVoidDialogOpen(true)}
                >
                  <Ban className="size-3.5" />
                  Void Voucher
                </Button>
              ) : (
                <span />
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => printDocument(`Profit-Voucher-${detail.voucherNo}`)}
                >
                  <FileDown className="size-3.5" />
                  Save PDF
                </Button>
                <Button
                  size="sm"
                  onClick={() => printDocument(`Profit-Voucher-${detail.voucherNo}`)}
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
          <p className="py-4 text-xs text-destructive">Unable to load profit payment voucher.</p>
        )}
      </NativeModal>

      {voidDialogOpen && detail && (
        <NativeModal
          open={voidDialogOpen}
          onClose={() => setVoidDialogOpen(false)}
          title={`Void Profit Voucher ${detail.voucherNo}`}
          subtitle="Restores remaining profit balance on the allocated challans/receives"
          maxWidthClass="max-w-md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (voidReason.trim().length < 3) {
                toast.error("Please enter at least 3 characters for void reason");
                return;
              }
              voidMutation.mutate();
            }}
            className="space-y-3.5 text-xs"
          >
            <FieldWrapper label="Reason for Voiding" htmlFor="void-profit-reason" required>
              <Textarea
                id="void-profit-reason"
                required
                autoFocus
                minLength={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Wrong challan selected or payment reversed"
              />
            </FieldWrapper>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setVoidDialogOpen(false)}>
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
