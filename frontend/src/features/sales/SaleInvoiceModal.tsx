"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Printer, ReceiptText, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/FormField";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { NativeModal } from "@/components/shared/NativeModal";
import { SaleReturnModal } from "@/features/sales/SaleReturnModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateTime } from "@/lib/utils";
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
    window.print();
  };

  return (
    <NativeModal
      open={Boolean(saleId)}
      onClose={handleClose}
      title={sale ? `Invoice ${sale.invoiceNo}` : "Sales Invoice"}
      subtitle={sale ? `${sale.customerName} • ${formatDateTime(sale.createdAt)}` : undefined}
      maxWidthClass="max-w-5xl"
    >
      {isLoading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">Loading invoice details...</div>
      ) : error || !sale ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error instanceof ApiClientError ? error.message : "Unable to load invoice details."}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Printable Invoice Area */}
          <div className="printable-invoice space-y-5 rounded-xl border border-border/70 bg-card p-5 sm:p-6">
            {/* Invoice Header */}
            <div className="flex flex-col gap-4 border-b border-border/70 pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <BrandLogo size="md" showTagline />
                <p className="text-xs text-muted-foreground">
                  Wholesale &amp; Retail Inventory Billing • Dhaka, Bangladesh
                </p>
              </div>
              <div className="space-y-1 text-left sm:text-right">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Sales Invoice
                </div>
                <div className="font-mono text-lg font-bold text-foreground">{sale.invoiceNo}</div>
                <div className="text-xs text-muted-foreground">{formatDateTime(sale.createdAt)}</div>
                <div className="flex flex-wrap gap-1.5 pt-1 sm:justify-end">
                  <Badge variant={sale.defaultSaleMode === "BULK" ? "info" : "neutral"}>
                    {sale.defaultSaleMode === "BULK" ? "Wholesale" : "Single"}
                  </Badge>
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
                  <Badge variant={sale.status === "COMPLETED" ? "success" : "destructive"}>
                    {sale.status}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Customer & Billing Metadata */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Customer
                </div>
                <div className="mt-1 text-sm font-semibold text-foreground">{sale.customerName}</div>
                <div className="text-xs text-muted-foreground">
                  {sale.customerPhone || "No phone"} • {sale.customerType}
                </div>
                {sale.customerAddress && (
                  <div className="mt-0.5 text-xs text-muted-foreground">{sale.customerAddress}</div>
                )}
              </div>

              <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Invoice Total
                </div>
                <div className="mt-1 text-xl font-bold text-primary">
                  {formatCurrency(sale.totalAmount)}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  Paid: <span className="font-semibold text-success">{formatCurrency(sale.paidAmount)}</span>{" "}
                  • Due:{" "}
                  <span
                    className={
                      Number(sale.dueAmount) > 0
                        ? "font-semibold text-destructive"
                        : "font-medium text-foreground"
                    }
                  >
                    {formatCurrency(sale.dueAmount)}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Cashier &amp; Audit
                </div>
                <div className="mt-1 text-sm font-medium text-foreground">
                  Billed by {sale.createdByName || "System"}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {sale.creditLimitOverridden ? "Credit limit override applied" : "Standard credit check"}
                </div>
              </div>
            </div>

            {sale.status === "VOIDED" && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                <span className="font-semibold">VOIDED:</span> {sale.voidReason || "No reason recorded"}
                {sale.voidedAt ? ` (${formatDateTime(sale.voidedAt)})` : ""}
              </div>
            )}

            {sale.notes && (
              <div className="rounded-xl border border-border/70 bg-muted/15 px-3.5 py-2.5 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Notes:</span> {sale.notes}
              </div>
            )}

            {/* Line Items */}
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Sold Items ({sale.items.length})
              </div>
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border/70 bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2.5">Product</th>
                      <th className="px-3.5 py-2.5">Mode</th>
                      <th className="px-3.5 py-2.5 text-right">Qty</th>
                      <th className="px-3.5 py-2.5 text-right">Suggested</th>
                      <th className="px-3.5 py-2.5 text-right">Sold Rate</th>
                      <th className="px-3.5 py-2.5 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {sale.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3.5 py-2.5">
                          <div className="font-medium text-foreground">{item.productName}</div>
                          <div className="text-xs text-muted-foreground">
                            {item.productSku}
                            {item.productNameBn ? ` • ${item.productNameBn}` : ""}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <Badge variant={item.saleMode === "BULK" ? "info" : "neutral"}>
                            {item.saleMode === "BULK" ? "Wholesale" : "Single"}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs">
                          {Number(item.qty).toLocaleString()} {item.unitLabel}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs text-muted-foreground">
                          {formatCurrency(item.suggestedPriceSnapshot)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs">
                          <div className="font-semibold text-foreground">
                            {formatCurrency(item.unitPrice)}
                          </div>
                          {item.isBelowSuggested && (
                            <span className="text-[10px] font-medium text-warning">
                              Below suggested
                            </span>
                          )}
                          {item.isBelowCost && (
                            <span className="ml-1 text-[10px] font-semibold text-destructive">
                              • Below cost
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-foreground">
                          {formatCurrency(item.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Totals & Payments */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <ReceiptText className="h-3.5 w-3.5" />
                  Linked Customer Receipts ({sale.payments.length})
                </div>
                {sale.payments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border/80 px-3.5 py-3 text-xs text-muted-foreground">
                    No receipts allocated yet (full Baki due).
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border/70">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border/70 bg-muted/40 uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Receipt</th>
                          <th className="px-3 py-2">Method</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                          <th className="px-3 py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {sale.payments.map((p) => (
                          <tr key={p.allocationId}>
                            <td className="px-3 py-2 font-mono font-medium">{p.receiptNo}</td>
                            <td className="px-3 py-2">{p.paymentMethod}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold">
                              {formatCurrency(p.allocatedAmount)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <Badge variant={p.status === "COMPLETED" ? "success" : "destructive"}>
                                {p.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-mono font-medium">{formatCurrency(sale.subtotalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Discount</span>
                  <span className="font-mono font-medium">-{formatCurrency(sale.discountAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-border/70 pt-2 text-base font-bold">
                  <span>Net Total</span>
                  <span className="font-mono text-primary">{formatCurrency(sale.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Paid Amount</span>
                  <span className="font-mono font-semibold text-success">
                    {formatCurrency(sale.paidAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Baki Due</span>
                  <span className="font-mono font-semibold text-destructive">
                    {formatCurrency(sale.dueAmount)}
                  </span>
                </div>
              </div>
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
            <div className="flex items-center gap-2">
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
