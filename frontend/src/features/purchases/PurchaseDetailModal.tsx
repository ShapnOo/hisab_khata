"use client";

import React, { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Banknote,
  Download,
  FileDown,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Printer,
  Receipt,
  RotateCcw,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Textarea } from "@/components/ui/FormField";
import { ClassicInvoicePaper } from "@/components/shared/ClassicInvoicePaper";
import { NativeModal } from "@/components/shared/NativeModal";
import { formatCurrency, formatDateTime, printDocument } from "@/lib/utils";
import { purchasesService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { PurchaseAttachmentMeta } from "@/types/api";
import { PurchaseReturnModal } from "./PurchaseReturnModal";

export interface PurchaseDetailModalProps {
  purchaseId: string | null;
  canVoid: boolean;
  canAttach: boolean;
  canPay: boolean;
  onClose: () => void;
  onPayReceive?: (supplierId: string, purchaseId: string) => void;
  onOpenPayment?: (paymentId: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PurchaseDetailModal({
  purchaseId,
  canVoid,
  canAttach,
  canPay,
  onClose,
  onPayReceive,
  onOpenPayment,
}: PurchaseDetailModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [returnOpen, setReturnOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["purchase-detail", purchaseId],
    queryFn: () => purchasesService.getById(purchaseId!),
    enabled: Boolean(purchaseId),
  });

  const attachMutation = useMutation({
    mutationFn: () => purchasesService.addAttachments(purchaseId!, pendingFiles),
    onSuccess: (added) => {
      toast.success(`${added.length} attachment${added.length > 1 ? "s" : ""} uploaded`);
      setPendingFiles([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      void queryClient.invalidateQueries({ queryKey: ["purchase-detail", purchaseId] });
      void queryClient.invalidateQueries({ queryKey: ["purchases"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to upload attachments");
    },
  });

  const voidMutation = useMutation({
    mutationFn: () => purchasesService.void(purchaseId!, voidReason.trim()),
    onSuccess: (updated) => {
      toast.success(`Stock-in ${updated.purchaseNo} voided and stock reversed`);
      setVoidDialogOpen(false);
      setVoidReason("");
      void queryClient.invalidateQueries({ queryKey: ["purchase-detail", purchaseId] });
      void queryClient.invalidateQueries({ queryKey: ["purchases"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-ledger"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to void receive");
    },
  });

  const detail = detailQuery.data;
  const hasPaymentsAttached = Boolean(detail && Number(detail.paidAmount) > 0);
  const canPayThisReceive =
    Boolean(detail) &&
    canPay &&
    detail?.status === "COMPLETED" &&
    Number(detail.dueAmount) > 0;

  const renderAttachmentRow = (att: PurchaseAttachmentMeta) => {
    const url = purchasesService.getAttachmentUrl(detail!.id, att.id);
    const isImage = att.mimeType.startsWith("image/");

    return (
      <div
        key={att.id}
        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            {isImage ? <ImageIcon className="size-4" /> : <FileText className="size-4" />}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-foreground truncate">{att.originalFilename}</p>
            <p className="text-[10px] text-muted-foreground">
              {att.mimeType} · {formatBytes(att.fileSizeBytes)}
            </p>
          </div>
        </div>

        <a
          href={url}
          download={att.originalFilename}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-2.5 py-1.5 text-[11px] font-bold text-foreground hover:bg-secondary transition-colors shrink-0"
        >
          <Download className="size-3.5" />
          Download
        </a>
      </div>
    );
  };

  return (
    <>
      <NativeModal
        open={Boolean(purchaseId)}
        onClose={onClose}
        title={detail ? `Stock-In Receive ${detail.purchaseNo}` : "Stock-In Receive Details"}
        subtitle={
          detail
            ? `${detail.supplierName} · Date: ${detail.purchaseDate}`
            : "Loading stock-in details"
        }
        maxWidthClass="max-w-6xl"
      >
        {detailQuery.isLoading ? (
          <p className="text-xs text-muted-foreground py-8 text-center">Loading receive details...</p>
        ) : detail ? (
          <div className="space-y-4 text-xs">
            <ClassicInvoicePaper
              documentTitle="PURCHASE INVOICE"
              metaRows={[
                { label: "DATE", value: detail.purchaseDate },
                { label: "RECEIVE #", value: detail.purchaseNo },
                { label: "SUPPLIER BILL", value: detail.supplierInvoiceNo || "—" },
                ...(detail.challanNo || detail.challanDate
                  ? [
                      {
                        label: "CHALLAN",
                        value: [detail.challanNo, detail.challanDate].filter(Boolean).join(" · "),
                      },
                    ]
                  : []),
                ...(detail.gatepassNo || detail.gatepassDate
                  ? [
                      {
                        label: "GATEPASS",
                        value: [detail.gatepassNo, detail.gatepassDate].filter(Boolean).join(" · "),
                      },
                    ]
                  : []),
                {
                  label: "STATUS",
                  value: detail.status === "VOIDED" ? "VOIDED" : detail.paymentStatus,
                  highlight: true,
                },
              ]}
              partyTitle="SUPPLIER"
              partyLines={[
                { text: detail.supplierName, bold: true },
                ...(detail.supplierCompany ? [{ text: detail.supplierCompany }] : []),
                ...(detail.supplierPhone ? [{ text: `Phone: ${detail.supplierPhone}` }] : []),
                { text: `Logged By: ${detail.createdByName}`, muted: true },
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
                  render: (_item, idx) => <span className="font-mono text-slate-500">{idx + 1}</span>,
                },
                {
                  key: "product",
                  header: "Description",
                  render: (item) => (
                    <div>
                      <div className="font-semibold text-slate-900">{item.productName}</div>
                      <div className="text-[10px] font-mono text-slate-500">{item.productSku}</div>
                    </div>
                  ),
                },
                {
                  key: "qty",
                  header: "Qty",
                  align: "right",
                  render: (item) => (
                    <span className="font-mono">
                      {Number(item.qty)} {item.unitLabel}
                    </span>
                  ),
                },
                {
                  key: "cost",
                  header: "Unit Cost",
                  align: "right",
                  render: (item) => <span className="font-mono">{formatCurrency(item.unitCost)}</span>,
                },
                {
                  key: "total",
                  header: "Amount",
                  align: "right",
                  render: (item) => (
                    <span className="font-mono font-bold text-slate-900">
                      {formatCurrency(item.lineTotal)}
                    </span>
                  ),
                },
              ]}
              rows={detail.items}
              rowKey={(item) => item.id}
              commentsTitle="OTHER COMMENTS & PAYMENTS"
              commentsContent={
                <>
                  {detail.payments.length > 0 && (
                    <div className="space-y-1">
                      {detail.payments.map((pm, idx) => (
                        <div key={pm.allocationId} className="flex justify-between gap-2">
                          <span className="font-mono">
                            {idx + 1}. {pm.voucherNo} ({pm.paymentMethod})
                            {pm.status === "VOIDED" ? " [VOIDED]" : ""}
                          </span>
                          <span className="font-mono font-semibold">
                            {formatCurrency(pm.allocatedAmount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {detail.notes && <p className="whitespace-pre-line">{detail.notes}</p>}
                  {detail.payments.length === 0 && !detail.notes && (
                    <p className="text-slate-500">
                      1. Stock-in receive logged on {formatDateTime(detail.createdAt)}.
                    </p>
                  )}
                </>
              }
              totals={[
                {
                  label: "TOTAL",
                  value: formatCurrency(detail.totalAmount),
                  isTotal: true,
                },
                {
                  label: "Paid",
                  value: formatCurrency(detail.paidAmount),
                  valueClassName: "text-emerald-700",
                },
                {
                  label: "Balance Due",
                  value: formatCurrency(detail.dueAmount),
                  valueClassName: Number(detail.dueAmount) > 0 ? "text-red-600 font-bold" : "",
                },
              ]}
              leftSignatureLabel="Supplier Signature"
              rightSignatureLabel="Authorized Signature"
            />

            <div className="no-print grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="font-bold text-foreground flex items-center gap-1.5">
                  <Paperclip className="size-3.5 text-primary" />
                  Challan & Bill Attachments ({detail.attachments.length})
                </h4>

                {detail.attachments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-3 text-muted-foreground">
                    No attachments uploaded with this stock-in.
                  </p>
                ) : (
                  <div className="space-y-2">{detail.attachments.map(renderAttachmentRow)}</div>
                )}

                {canAttach && detail.status === "COMPLETED" && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      onChange={(e) => setPendingFiles(Array.from(e.target.files ?? []))}
                      className="text-[11px] file:mr-2 file:rounded-lg file:border file:border-border file:bg-secondary/60 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-foreground cursor-pointer"
                    />
                    {pendingFiles.length > 0 && (
                      <Button
                        size="xs"
                        loading={attachMutation.isPending}
                        onClick={() => attachMutation.mutate()}
                      >
                        <Upload className="size-3.5" />
                        Upload ({pendingFiles.length})
                      </Button>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-foreground flex items-center gap-1.5">
                  <Receipt className="size-3.5 text-primary" />
                  Payment Vouchers Applied ({detail.payments.length})
                </h4>

                {detail.payments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-3 text-muted-foreground">
                    No payment voucher allocated to this receive yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detail.payments.map((pm) => (
                      <div
                        key={pm.allocationId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2"
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-primary">
                              {pm.voucherNo}
                            </span>
                            <Badge variant={pm.status === "VOIDED" ? "destructive" : "info"}>
                              {pm.paymentMethod} · {pm.status}
                            </Badge>
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {formatDateTime(pm.paidAt)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-bold tabular-nums">
                            {formatCurrency(pm.allocatedAmount)}
                          </span>
                          {onOpenPayment && (
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => onOpenPayment(pm.paymentId)}
                            >
                              View
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
              <div className="flex flex-wrap items-center gap-2">
                {canPayThisReceive && onPayReceive && (
                  <Button
                    size="sm"
                    onClick={() => onPayReceive(detail.supplierId, detail.id)}
                  >
                    <Banknote className="size-3.5" />
                    Pay Due ({formatCurrency(detail.dueAmount)})
                  </Button>
                )}
                {canAttach && detail.status === "COMPLETED" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReturnOpen(true)}
                  >
                    <RotateCcw className="size-3.5" />
                    Return Stock
                  </Button>
                )}
                {canVoid && detail.status === "COMPLETED" && (
                  hasPaymentsAttached ? (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                      To void this receive, void its linked payment voucher(s) first.
                    </p>
                  ) : (
                    <Button
                      variant="destructiveSoft"
                      size="sm"
                      onClick={() => setVoidDialogOpen(true)}
                    >
                      <Ban className="size-3.5" />
                      Void Stock-In Receive
                    </Button>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => printDocument(`Purchase-${detail.purchaseNo}`)}
                >
                  <FileDown className="size-3.5" />
                  Save PDF
                </Button>
                <Button
                  size="sm"
                  onClick={() => printDocument(`Purchase-${detail.purchaseNo}`)}
                >
                  <Printer className="size-3.5" />
                  Print Receive
                </Button>
                <Button variant="outline" size="sm" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-destructive py-4">Unable to load stock-in details.</p>
        )}
      </NativeModal>

      {voidDialogOpen && detail && (
        <NativeModal
          open={voidDialogOpen}
          onClose={() => setVoidDialogOpen(false)}
          title={`Void Receive ${detail.purchaseNo}`}
          subtitle="Reverses added stock quantities and removes supplier payable for this receive"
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
            <FieldWrapper label="Reason for Voiding" htmlFor="void-purchase-reason" required>
              <Textarea
                id="void-purchase-reason"
                required
                autoFocus
                minLength={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Wrong products entered or duplicate challan"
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

      {returnOpen && detail && (
        <PurchaseReturnModal
          open={returnOpen}
          initialPurchaseId={detail.id}
          onClose={() => setReturnOpen(false)}
          onReturned={() => {
            void detailQuery.refetch();
          }}
        />
      )}
    </>
  );
}
