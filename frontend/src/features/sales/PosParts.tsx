"use client";

import React from "react";
import { RotateCcw, Trash2, UserPlus, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { formatCurrency } from "@/lib/utils";
import type { CustomerRecord, PaymentMethod, SaleMode } from "@/types/api";

export interface PosCartRow {
  productId: string;
  name: string;
  nameBn: string | null;
  sku: string;
  unitLabel: string;
  currentStock: number;
  singleSalePrice: number;
  bulkSalePrice: number;
  costPrice: number | null;
  saleMode: SaleMode;
  qty: number;
  unitPrice: number;
}

interface PosCartTableProps {
  items: PosCartRow[];
  onChangeMode: (productId: string, mode: SaleMode) => void;
  onChangeQty: (productId: string, qty: number) => void;
  onChangeUnitPrice: (productId: string, price: number) => void;
  onResetSuggestedPrice: (productId: string) => void;
  onRemoveItem: (productId: string) => void;
}

export function PosCartTable({
  items,
  onChangeMode,
  onChangeQty,
  onChangeUnitPrice,
  onResetSuggestedPrice,
  onRemoveItem,
}: PosCartTableProps) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border/80 bg-muted/15 px-6 py-12 text-center">
        <p className="text-sm font-medium text-foreground">Your POS cart is empty</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Search by product name, Bengali name, SKU, or barcode above to add items.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-border/70 bg-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border/70 bg-muted/40 text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-3.5 py-2.5">Product</th>
            <th className="px-3.5 py-2.5">Sale Mode</th>
            <th className="px-3.5 py-2.5 text-right">Qty</th>
            <th className="px-3.5 py-2.5 text-right">Unit Price (Editable)</th>
            <th className="px-3.5 py-2.5 text-right">Line Total</th>
            <th className="px-3.5 py-2.5 text-right">Remove</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {items.map((item) => {
            const suggested =
              item.saleMode === "BULK" ? item.bulkSalePrice : item.singleSalePrice;
            const isModified = Math.abs(item.unitPrice - suggested) > 0.005;
            const isBelowSuggested = item.unitPrice < suggested;
            const isBelowCost = item.costPrice !== null && item.unitPrice < item.costPrice;
            const overStock = item.qty > item.currentStock;
            const lineTotal = item.qty * item.unitPrice;

            return (
              <tr key={item.productId} className="align-top">
                <td className="px-3.5 py-3">
                  <div className="font-semibold text-foreground">{item.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {item.sku}
                    {item.nameBn ? ` • ${item.nameBn}` : ""}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className={overStock ? "font-semibold text-destructive" : "text-muted-foreground"}>
                      Stock: {item.currentStock} {item.unitLabel}
                    </span>
                    {overStock && <Badge variant="destructive">Exceeds Stock</Badge>}
                  </div>
                </td>

                <td className="px-3.5 py-3">
                  <div className="inline-flex rounded-lg border border-border/80 bg-muted/30 p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeMode(item.productId, "SINGLE")}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        item.saleMode === "SINGLE"
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeMode(item.productId, "BULK")}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        item.saleMode === "BULK"
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Wholesale
                    </button>
                  </div>
                </td>

                <td className="px-3.5 py-3 text-right">
                  <Input
                    type="number"
                    min={0.001}
                    step="any"
                    value={item.qty}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onChangeQty(item.productId, Number.isFinite(val) && val > 0 ? val : 0);
                    }}
                    className="ml-auto w-24 text-right font-mono"
                  />
                  <div className="mt-1 text-[11px] text-muted-foreground">{item.unitLabel}</div>
                </td>

                <td className="px-3.5 py-3 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={item.unitPrice}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChangeUnitPrice(item.productId, Number.isFinite(val) && val >= 0 ? val : 0);
                      }}
                      className="w-28 text-right font-mono"
                    />
                    {isModified && (
                      <button
                        type="button"
                        title="Reset to suggested price"
                        onClick={() => onResetSuggestedPrice(item.productId)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    Suggested: {formatCurrency(suggested)}
                  </div>
                  {isBelowCost ? (
                    <div className="text-[11px] font-semibold text-destructive">Below cost!</div>
                  ) : isBelowSuggested ? (
                    <div className="text-[11px] font-medium text-warning">Below suggested</div>
                  ) : null}
                </td>

                <td className="px-3.5 py-3 text-right font-mono font-bold text-foreground">
                  {formatCurrency(lineTotal)}
                </td>

                <td className="px-3.5 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.productId)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title="Remove line item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface PosCheckoutCardProps {
  customers: CustomerRecord[];
  customerId: string;
  onCustomerChange: (customerId: string) => void;
  onOpenQuickAddCustomer: () => void;
  canQuickAddCustomer: boolean;
  subtotal: number;
  discountAmount: string;
  onDiscountChange: (val: string) => void;
  paidAmount: string;
  onPaidAmountChange: (val: string) => void;
  paymentMethod: PaymentMethod;
  onPaymentMethodChange: (val: PaymentMethod) => void;
  referenceNo: string;
  onReferenceNoChange: (val: string) => void;
  notes: string;
  onNotesChange: (val: string) => void;
  overrideCreditLimit: boolean;
  onOverrideCreditLimitChange: (val: boolean) => void;
  canOverrideCreditLimit: boolean;
  isSubmitting: boolean;
  canSubmit: boolean;
  errorMsg: string | null;
  onSubmit: () => void;
}

export function PosCheckoutCard({
  customers,
  customerId,
  onCustomerChange,
  onOpenQuickAddCustomer,
  canQuickAddCustomer,
  subtotal,
  discountAmount,
  onDiscountChange,
  paidAmount,
  onPaidAmountChange,
  paymentMethod,
  onPaymentMethodChange,
  referenceNo,
  onReferenceNoChange,
  notes,
  onNotesChange,
  overrideCreditLimit,
  onOverrideCreditLimitChange,
  canOverrideCreditLimit,
  isSubmitting,
  canSubmit,
  errorMsg,
  onSubmit,
}: PosCheckoutCardProps) {
  const selectedCustomer = customers.find((c) => c.id === customerId) ?? null;
  const discountNum = Math.max(0, Number(discountAmount) || 0);
  const netTotal = Math.max(0, subtotal - discountNum);
  const paidNum = Math.max(0, Math.min(netTotal, Number(paidAmount) || 0));
  const dueNum = Math.max(0, netTotal - paidNum);

  const isWalkIn = selectedCustomer?.isWalkIn ?? false;
  const currentDue = Number(selectedCustomer?.currentDue ?? 0);
  const creditLimit = Number(selectedCustomer?.creditLimit ?? 0);
  const projectedDue = currentDue + dueNum;
  const exceedsCreditLimit = !isWalkIn && creditLimit > 0 && dueNum > 0 && projectedDue > creditLimit;

  return (
    <Card className="sticky top-20">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Checkout &amp; Baki Settlement</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Customer Select */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Customer
            </span>
            {canQuickAddCustomer && (
              <button
                type="button"
                onClick={onOpenQuickAddCustomer}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Quick Add
              </button>
            )}
          </div>
          <SearchableSelect
            value={customerId}
            onChange={onCustomerChange}
            placeholder="Select customer..."
            options={customers.map((c) => ({
              value: c.id,
              label: c.isWalkIn ? `${c.name} (Cash Only)` : `${c.name} (${c.customerType})`,
              hint: c.phone || (Number(c.currentDue) > 0 ? `Due: ${formatCurrency(c.currentDue)}` : undefined),
            }))}
          />
          {selectedCustomer && (
            <div className="flex items-center justify-between rounded-lg bg-muted/30 px-2.5 py-1.5 text-xs">
              <span className="text-muted-foreground">
                Current Baki:{" "}
                <span className="font-semibold text-foreground">
                  {formatCurrency(selectedCustomer.currentDue)}
                </span>
              </span>
              <span className="text-muted-foreground">
                Limit:{" "}
                <span className="font-semibold text-foreground">
                  {isWalkIn
                    ? "Cash Only"
                    : selectedCustomer.creditLimit !== null
                      ? formatCurrency(selectedCustomer.creditLimit)
                      : "Unlimited"}
                </span>
              </span>
            </div>
          )}
        </div>

        {/* Discount & Paid Quick Chips */}
        <div className="grid grid-cols-2 gap-3">
          <FieldWrapper label="Discount (৳)">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={discountAmount}
              onChange={(e) => onDiscountChange(e.target.value)}
            />
          </FieldWrapper>
          <FieldWrapper label="Paid Now (৳)">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={paidAmount}
              onChange={(e) => onPaidAmountChange(e.target.value)}
            />
          </FieldWrapper>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPaidAmountChange(netTotal.toFixed(2))}
          >
            Full Paid
          </Button>
          {!isWalkIn && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onPaidAmountChange((netTotal * 0.5).toFixed(2))}
              >
                Partial (50%)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onPaidAmountChange("0")}
              >
                Full Baki
              </Button>
            </>
          )}
        </div>

        {/* Payment Method & Ref */}
        {paidNum > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <FieldWrapper label="Method">
              <Select
                value={paymentMethod}
                onChange={(e) => onPaymentMethodChange(e.target.value as PaymentMethod)}
              >
                <option value="CASH">Cash</option>
                <option value="BKASH">bKash</option>
                <option value="NAGAD">Nagad</option>
                <option value="BANK">Bank Transfer</option>
                <option value="CARD">Card</option>
              </Select>
            </FieldWrapper>
            <FieldWrapper label="Ref / Trx ID">
              <Input
                placeholder="Optional"
                value={referenceNo}
                onChange={(e) => onReferenceNoChange(e.target.value)}
              />
            </FieldWrapper>
          </div>
        )}

        <FieldWrapper label="Notes">
          <Textarea
            rows={2}
            placeholder="Delivery note or invoice remark..."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </FieldWrapper>

        {/* Walk-in Baki Guard */}
        {isWalkIn && dueNum > 0.005 && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            Walk-in customers cannot purchase on Baki. Set Paid Now to {formatCurrency(netTotal)}.
          </div>
        )}

        {/* Credit Limit Warning & Override */}
        {exceedsCreditLimit && (
          <div className="space-y-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs">
            <div className="flex items-start gap-2 font-medium text-warning-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span>
                Projected due ({formatCurrency(projectedDue)}) exceeds credit limit (
                {formatCurrency(creditLimit)}).
              </span>
            </div>
            {canOverrideCreditLimit ? (
              <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={overrideCreditLimit}
                  onChange={(e) => onOverrideCreditLimitChange(e.target.checked)}
                  className="h-4 w-4 rounded border-border"
                />
                Override credit limit for this invoice
              </label>
            ) : (
              <p className="text-destructive">
                Ask a Manager or Owner to override the credit limit, or collect more cash.
              </p>
            )}
          </div>
        )}

        {/* Totals Breakdown */}
        <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/20 p-3.5 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="font-mono">{formatCurrency(subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Discount</span>
            <span className="font-mono">-{formatCurrency(discountNum)}</span>
          </div>
          <div className="flex justify-between border-t border-border/70 pt-1.5 text-base font-bold">
            <span>Net Payable</span>
            <span className="font-mono text-primary">{formatCurrency(netTotal)}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Paid Now</span>
            <span className="font-mono font-semibold text-success">{formatCurrency(paidNum)}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Baki Due</span>
            <span className="font-mono font-semibold text-destructive">
              {formatCurrency(dueNum)}
            </span>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {errorMsg}
          </div>
        )}

        <Button
          type="button"
          className="w-full"
          disabled={!canSubmit || isSubmitting}
          onClick={onSubmit}
        >
          {isSubmitting ? "Creating Invoice..." : "Complete Sale & Print Invoice"}
        </Button>
      </CardContent>
    </Card>
  );
}
