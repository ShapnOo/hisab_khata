"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, FileDown, Printer, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/FormField";
import { BrandLogo } from "@/components/shared/BrandLogo";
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
          {/* Clean, Classy Printable Paper Invoice */}
          <div className="printable-invoice rounded-xl border border-border/70 bg-white p-6 sm:p-8 text-slate-900 shadow-2xs space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row print:flex-row sm:items-start print:items-start justify-between gap-4 border-b-2 border-slate-900/10 pb-5">
              <div className="space-y-1.5">
                <BrandLogo size="md" />
                <p className="text-xs text-slate-500">
                  Dhaka, Bangladesh · Inventory &amp; Wholesale/Retail Billing
                </p>
              </div>

              <div className="sm:text-right print:text-right space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  Invoice
                </div>
                <div className="font-mono text-xl font-black tracking-tight text-slate-900">
                  {sale.invoiceNo}
                </div>
                <div className="text-xs text-slate-500">{formatDateTime(sale.createdAt)}</div>
                <div className="flex flex-wrap sm:justify-end gap-1.5 pt-1">
                  <Badge
                    variant={
                      sale.paymentStatus === "PAID"
                        ? "success"
                        : sale.paymentStatus === "PARTIAL"
                          ? "warning"
                          : "destructive"
                    }
                  >
                    {sale.paymentStatus}
                  </Badge>
                  {sale.status === "VOIDED" && <Badge variant="destructive">VOIDED</Badge>}
                </div>
              </div>
            </div>

            {/* Void Banner if Voided */}
            {sale.status === "VOIDED" && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
                <strong>VOIDED:</strong> {sale.voidReason || "Invoice voided"}
                {sale.voidedAt ? ` · ${formatDateTime(sale.voidedAt)}` : ""}
              </div>
            )}

            {/* Bill To & Invoice Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-6 text-xs">
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Bill To
                </div>
                <div className="text-sm font-bold text-slate-900">{sale.customerName}</div>
                {sale.customerPhone && <div className="text-slate-600">{sale.customerPhone}</div>}
                {sale.customerAddress && (
                  <div className="text-slate-500">{sale.customerAddress}</div>
                )}
              </div>

              <div className="space-y-1 sm:text-right print:text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Invoice Summary
                </div>
                <div className="text-slate-600">
                  Sale Type:{" "}
                  <span className="font-semibold text-slate-900">
                    {sale.defaultSaleMode === "BULK" ? "Wholesale" : "Single Retail"}
                  </span>
                </div>
                <div className="text-slate-600">
                  Billed By:{" "}
                  <span className="font-semibold text-slate-900">
                    {sale.createdByName || "Staff"}
                  </span>
                </div>
                <div className="text-slate-600">
                  Items: <span className="font-semibold text-slate-900">{sale.items.length}</span>
                </div>
              </div>
            </div>

            {/* Clean Line Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3 w-10">#</th>
                    <th className="py-2.5 px-3">Item Description</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit Price</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sale.items.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="py-3 px-3 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{item.productName}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.productSku}
                          {item.productNameBn ? ` · ${item.productNameBn}` : ""}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">
                        {Number(item.qty).toLocaleString()} {item.unitLabel}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Notes / Payments + Totals */}
            <div className="grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-6 pt-2">
              <div className="sm:col-span-7 print:col-span-7 space-y-3 text-xs">
                {sale.payments.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Payments Received
                    </div>
                    <div className="space-y-1">
                      {sale.payments.map((p) => (
                        <div
                          key={p.allocationId}
                          className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-1.5 text-[11px]"
                        >
                          <span className="font-mono text-slate-700">
                            {p.receiptNo} · {p.paymentMethod}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {formatCurrency(p.allocatedAmount)}
                            {p.status === "VOIDED" ? " (VOIDED)" : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {sale.notes && (
                  <div className="space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Notes
                    </div>
                    <p className="text-slate-600 whitespace-pre-line">{sale.notes}</p>
                  </div>
                )}
              </div>

              <div className="sm:col-span-5 print:col-span-5 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatCurrency(sale.subtotalAmount)}</span>
                </div>
                {hasDiscount && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span className="font-mono">-{formatCurrency(sale.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
                  <span>Total</span>
                  <span className="font-mono">{formatCurrency(sale.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Paid</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatCurrency(sale.paidAmount)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold">
                  <span className="text-slate-700">Balance Due</span>
                  <span
                    className={`font-mono ${dueNum > 0 ? "text-red-600 font-bold" : "text-slate-900"}`}
                  >
                    {formatCurrency(sale.dueAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Print Signature & Thank You Footer */}
            <div className="grid grid-cols-2 gap-8 border-t border-slate-200 pt-8 text-[11px] text-slate-400">
              <div>
                <div className="w-40 border-b border-slate-300 pb-6" />
                <div className="mt-1.5 font-medium text-slate-500">Customer Signature</div>
              </div>
              <div className="flex flex-col items-end">
                <div className="w-40 border-b border-slate-300 pb-6" />
                <div className="mt-1.5 font-medium text-slate-500">Authorized Signature</div>
              </div>
            </div>
            <div className="text-center text-[11px] text-slate-400 pt-1">
              Thank you for your business!
            </div>
          </div>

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
