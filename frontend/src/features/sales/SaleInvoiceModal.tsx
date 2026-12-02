"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, FileDown, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/FormField";
import { ClassicInvoicePaper } from "@/components/shared/ClassicInvoicePaper";
import { NativeModal } from "@/components/shared/NativeModal";
import { SaleReturnModal } from "@/features/sales/SaleReturnModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateTime, printDocument } from "@/lib/utils";
import { ApiClientError } from "@/services/apiClient";
import { salesService } from "@/services/sales.service";

interface SaleInvoiceModalProps {
  saleId: string | null;
  onClose: () => void;
  onVoided?: () => void;
}

export function SaleInvoiceModal({ saleId, onClose, onVoided }: SaleInvoiceModalProps) {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canVoid = hasPermission("sales:void");
  const canReturn = hasPermission("sales:create");

  const [showVoidForm, setShowVoidForm] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);

  const { data: sale, isLoading, error } = useQuery({
    queryKey: ["sale-detail", saleId],
    queryFn: () => salesService.getById(saleId!),
    enabled: Boolean(saleId),
  });

  const voidMutation = useMutation({
    mutationFn: async () => {
      if (!saleId) throw new Error("Missing sale ID");
      return salesService.voidSale(saleId, voidReason.trim());
    },
    onSuccess: async () => {
      setShowVoidForm(false);
      setVoidReason("");
      setVoidError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sale-detail", saleId] }),
        queryClient.invalidateQueries({ queryKey: ["sales"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["customers"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["profit-variance-report"] }),
      ]);
      onVoided?.();
    },
    onError: (err) => {
      setVoidError(err instanceof ApiClientError ? err.message : "Failed to void invoice");
    },
  });

  const handleClose = () => {
    setShowVoidForm(false);
    setVoidReason("");
    setVoidError(null);
    onClose();
  };

  const handlePrint = () => {
    printDocument(sale ? `Invoice-${sale.invoiceNo}` : "Hisab-Khata-Invoice");
  };

  const hasDiscount = sale ? Number(sale.discountAmount) > 0.005 : false;
  const dueNum = sale ? Number(sale.dueAmount) : 0;

  return (
    <NativeModal
      open={Boolean(saleId)}
      onClose={handleClose}
      title={sale ? `Invoice ${sale.invoiceNo}` : "Sales Invoice"}
      subtitle={sale ? `${sale.customerName} · ${formatDateTime(sale.createdAt)}` : undefined}
      maxWidthClass="max-w-4xl"
    >
      {isLoading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">Loading invoice...</div>
      ) : error || !sale ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error instanceof ApiClientError ? error.message : "Unable to load invoice."}
        </div>
      ) : (
        <div className="space-y-5">
          <ClassicInvoicePaper
            documentTitle="INVOICE"
            metaRows={[
              { label: "DATE", value: formatDateTime(sale.createdAt) },
              { label: "INVOICE #", value: sale.invoiceNo },
              {
                label: "SALE TYPE",
                value: sale.defaultSaleMode === "BULK" ? "Wholesale" : "Single Retail",
              },
              {
                label: "STATUS",
                value: sale.status === "VOIDED" ? "VOIDED" : sale.paymentStatus,
                highlight: true,
              },
            ]}
            partyTitle="BILL TO"
            partyLines={[
              { text: sale.customerName, bold: true },
              ...(sale.customerPhone ? [{ text: `Phone: ${sale.customerPhone}` }] : []),
              ...(sale.customerAddress ? [{ text: sale.customerAddress, muted: true }] : []),
              { text: `Billed By: ${sale.createdByName || "Staff"}`, muted: true },
            ]}
            voidBanner={
              sale.status === "VOIDED"
                ? `VOIDED: ${sale.voidReason || "Invoice voided"}${
                    sale.voidedAt ? ` · ${formatDateTime(sale.voidedAt)}` : ""
                  }`
                : null
            }
            columns={[
              {
                key: "idx",
                header: "#",
                widthClass: "w-10",
                align: "center",
                render: (_item, idx) => (
                  <span className="font-mono text-slate-500">{idx + 1}</span>
                ),
              },
              {
                key: "desc",
                header: "Description",
                render: (item) => (
                  <div>
                    <div className="font-semibold text-slate-900">{item.productName}</div>
                    <div className="text-[10px] text-slate-500">
                      {item.productSku}
                      {item.productNameBn ? ` · ${item.productNameBn}` : ""}
                    </div>
                  </div>
                ),
              },
              {
                key: "qty",
                header: "Qty",
                align: "right",
                render: (item) => (
                  <span className="font-mono">
                    {Number(item.qty).toLocaleString()} {item.unitLabel}
                  </span>
                ),
              },
              {
                key: "unitPrice",
                header: "Unit Price",
                align: "right",
                render: (item) => (
                  <span className="font-mono">{formatCurrency(item.unitPrice)}</span>
                ),
              },
              {
                key: "amount",
                header: "Amount",
                align: "right",
                render: (item) => (
                  <span className="font-mono font-bold text-slate-900">
                    {formatCurrency(item.lineTotal)}
                  </span>
                ),
              },
            ]}
            rows={sale.items}
            rowKey={(item) => item.id}
            commentsTitle="OTHER COMMENTS & PAYMENTS"
            commentsContent={
              <>
                {sale.payments.length > 0 && (
                  <div className="space-y-1">
                    {sale.payments.map((p, idx) => (
                      <div key={p.allocationId} className="flex justify-between gap-2">
                        <span className="font-mono">
                          {idx + 1}. {p.receiptNo} ({p.paymentMethod})
                          {p.status === "VOIDED" ? " [VOIDED]" : ""}
                        </span>
                        <span className="font-mono font-semibold">
                          {formatCurrency(p.allocatedAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {sale.notes && <p className="whitespace-pre-line">{sale.notes}</p>}
                {sale.payments.length === 0 && !sale.notes && (
                  <p className="text-slate-500">
                    1. Please quote invoice #{sale.invoiceNo} on all Baki payments.
                  </p>
                )}
              </>
            }
            totals={[
              { label: "Subtotal", value: formatCurrency(sale.subtotalAmount) },
              {
                label: "Discount",
                value: hasDiscount
                  ? `-${formatCurrency(sale.discountAmount)}`
                  : formatCurrency(0),
                valueClassName: hasDiscount ? "text-amber-700" : "text-slate-500",
              },
              {
                label: "TOTAL",
                value: formatCurrency(sale.totalAmount),
                isTotal: true,
              },
              {
                label: "Paid",
                value: formatCurrency(sale.paidAmount),
                valueClassName: "text-emerald-700",
              },
              {
                label: "Balance Due",
                value: formatCurrency(sale.dueAmount),
                valueClassName: dueNum > 0 ? "text-red-600 font-bold" : "text-slate-900",
              },
            ]}
          />

          {/* Void Form (non-printable) */}
          {showVoidForm && sale.status === "COMPLETED" && (
            <div className="no-print space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
              <div className="text-sm font-semibold text-destructive">
                Void Invoice {sale.invoiceNo}
              </div>
              <p className="text-xs text-muted-foreground">
                Voiding restores deducted product stock and cancels any 1:1 POS receipt linked exclusively to this invoice.
              </p>
              {voidError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {voidError}
                </div>
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  placeholder="Enter reason for voiding (minimum 3 characters)..."
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                />
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={voidReason.trim().length < 3 || voidMutation.isPending}
                    onClick={() => voidMutation.mutate()}
                  >
                    {voidMutation.isPending ? "Voiding..." : "Confirm Void"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setShowVoidForm(false);
                      setVoidError(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {canReturn && sale.status === "COMPLETED" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setReturnModalOpen(true)}
                >
                  <RotateCcw className="h-4 w-4" />
                  Return Items
                </Button>
              )}
              {canVoid && sale.status === "COMPLETED" && !showVoidForm && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setShowVoidForm(true)}
                >
                  <Ban className="h-4 w-4" />
                  Void Invoice
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handlePrint}>
                <FileDown className="h-4 w-4" />
                Save PDF
              </Button>
              <Button variant="outline" size="sm" onClick={handlePrint}>
                <Printer className="h-4 w-4" />
                Print Invoice
              </Button>
              <Button size="sm" onClick={handleClose}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      <SaleReturnModal
        open={returnModalOpen}
        initialSaleId={saleId}
        onClose={() => setReturnModalOpen(false)}
        onReturned={onVoided}
      />
    </NativeModal>
  );
}
