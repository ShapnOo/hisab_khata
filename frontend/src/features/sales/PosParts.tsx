"use client";

import React from "react";
import {
  AlertTriangle,
  Barcode,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { NativeModal } from "@/components/shared/NativeModal";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { formatCurrency } from "@/lib/utils";
import type {
  CategoryRecord,
  CustomerRecord,
  PaymentMethod,
  ProductRecord,
  SaleMode,
} from "@/types/api";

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

interface PosCartPaneProps {
  items: PosCartRow[];
  onChangeMode: (productId: string, mode: SaleMode) => void;
  onChangeQty: (productId: string, qty: number) => void;
  onChangeUnitPrice: (productId: string, price: number) => void;
  onResetSuggestedPrice: (productId: string) => void;
  onRemoveItem: (productId: string) => void;
}

export function PosCartPane({
  items,
  onChangeMode,
  onChangeQty,
  onChangeUnitPrice,
  onResetSuggestedPrice,
  onRemoveItem,
}: PosCartPaneProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/15 px-6 py-16 text-center min-h-[340px]">
        <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Barcode className="size-6" />
        </div>
        <p className="text-sm font-semibold text-foreground">Scan barcode or pick a product to start</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Press <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px]">Enter</kbd> after scan ·{" "}
          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px]">F2</kbd> to focus search
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto rounded-xl border border-border/70 bg-background min-h-[340px] max-h-[460px]">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 z-10 border-b border-border/70 bg-muted/60 text-[10px] font-bold uppercase tracking-wider text-muted-foreground backdrop-blur-xs">
          <tr>
            <th className="px-3 py-2.5">Item &amp; Unit Price</th>
            <th className="px-2 py-2.5 text-center">Mode</th>
            <th className="px-2 py-2.5 text-center">Qty</th>
            <th className="px-3 py-2.5 text-right">Net</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {items.map((item) => {
            const suggested =
              item.saleMode === "BULK" ? item.bulkSalePrice : item.singleSalePrice;
            const isModified = Math.abs(item.unitPrice - suggested) > 0.005;
            const isBelowSuggested = item.unitPrice < suggested;
            const isBelowCost = item.costPrice !== null && item.unitPrice < item.costPrice;
            const overStock = item.qty > item.currentStock;
            const lineTotal = item.qty * item.unitPrice;

            return (
              <tr key={item.productId} className="align-top hover:bg-muted/20 transition-colors">
                {/* Item + Editable Price */}
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-foreground leading-snug">{item.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                    <span className="font-mono">{item.sku}</span>
                    <span>·</span>
                    <span className={overStock ? "font-bold text-destructive" : ""}>
                      Stock: {item.currentStock} {item.unitLabel}
                    </span>
                    {overStock && <Badge variant="destructive">Exceeds Stock</Badge>}
                  </div>

                  {/* Inline Editable Price */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <div className="relative flex items-center">
                      <span className="pointer-events-none absolute left-2 text-[11px] font-semibold text-muted-foreground">
                        ৳
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        aria-label={`Unit price for ${item.name}`}
                        value={item.unitPrice}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onChangeUnitPrice(
                            item.productId,
                            Number.isFinite(val) && val >= 0 ? val : 0
                          );
                        }}
                        className="h-7 w-24 rounded-lg border border-border bg-card pl-5 pr-1.5 text-right font-mono text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>

                    {isModified && (
                      <button
                        type="button"
                        title={`Reset to suggested (${formatCurrency(suggested)})`}
                        onClick={() => onResetSuggestedPrice(item.productId)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-border/80 bg-card px-1.5 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="size-3" />
                        Reset
                      </button>
                    )}

                    <span className="text-[10px] text-muted-foreground">
                      Sug: {formatCurrency(suggested)}
                    </span>

                    {isBelowCost ? (
                      <span className="text-[10px] font-bold text-destructive">Below cost!</span>
                    ) : isBelowSuggested ? (
                      <span className="text-[10px] font-semibold text-warning">Modified</span>
                    ) : null}
                  </div>
                </td>

                {/* Per-line Single / Wholesale toggle */}
                <td className="px-2 py-2.5 text-center">
                  <div className="inline-flex rounded-lg border border-border/80 bg-muted/30 p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeMode(item.productId, "SINGLE")}
                      className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                        item.saleMode === "SINGLE"
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeMode(item.productId, "BULK")}
                      className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                        item.saleMode === "BULK"
                          ? "bg-amber-500 text-white shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Bulk
                    </button>
                  </div>
                </td>

                {/* Qty Stepper */}
                <td className="px-2 py-2.5 text-center">
                  <div className="inline-flex items-center rounded-lg border border-border bg-card">
                    <button
                      type="button"
                      onClick={() =>
                        item.qty <= 1
                          ? onRemoveItem(item.productId)
                          : onChangeQty(item.productId, Math.max(1, item.qty - 1))
                      }
                      className="flex h-7 w-6 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground rounded-l-lg"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="size-3" />
                    </button>
                    <input
                      type="number"
                      min={0.001}
                      step="any"
                      value={item.qty}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChangeQty(item.productId, Number.isFinite(val) && val > 0 ? val : 0);
                      }}
                      className="h-7 w-12 bg-transparent text-center font-mono text-xs font-bold text-foreground focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => onChangeQty(item.productId, item.qty + 1)}
                      className="flex h-7 w-6 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground rounded-r-lg"
                      aria-label="Increase quantity"
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted-foreground">{item.unitLabel}</div>
                </td>

                {/* Net Total + Remove */}
                <td className="px-3 py-2.5 text-right">
                  <div className="font-mono text-xs font-extrabold text-foreground">
                    {formatCurrency(lineTotal)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.productId)}
                    className="mt-1.5 inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground hover:text-destructive"
                    title="Remove item"
                  >
                    <Trash2 className="size-3" />
                    Remove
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

interface PosCatalogPaneProps {
  products: ProductRecord[];
  categories: CategoryRecord[];
  isLoading: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  selectedCategoryId: string;
  onCategoryChange: (catId: string) => void;
  activeMode: SaleMode;
  cartQtyMap: Map<string, number>;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onAddProduct: (product: ProductRecord) => void;
  onScanSubmit: () => void;
}

export function PosCatalogPane({
  products,
  categories,
  isLoading,
  search,
  onSearchChange,
  selectedCategoryId,
  onCategoryChange,
  activeMode,
  cartQtyMap,
  searchInputRef,
  onAddProduct,
  onScanSubmit,
}: PosCatalogPaneProps) {
  return (
    <div className="flex flex-col gap-3 h-full">
      {/* Search / Barcode Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={searchInputRef}
          placeholder="Scan barcode / SKU / product name (F2)..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onScanSubmit();
            }
          }}
          className="pl-9 pr-14 h-10 bg-background"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
          F2
        </kbd>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => onCategoryChange("")}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            selectedCategoryId === ""
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          All ({products.length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onCategoryChange(cat.id)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategoryId === cat.id
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Product Table */}
      <div className="flex-1 overflow-y-auto rounded-xl border border-border/70 bg-background min-h-[420px] max-h-[560px]">
        {isLoading ? (
          <div className="py-16 text-center text-xs text-muted-foreground">
            Loading catalog...
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center text-xs text-muted-foreground">
            No active products found.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-border/70 bg-muted/60 text-[10px] font-bold uppercase tracking-wider text-muted-foreground backdrop-blur-xs">
              <tr>
                <th className="px-3 py-2.5">Product</th>
                <th className="px-2 py-2.5 hidden sm:table-cell">Barcode</th>
                <th className="px-2 py-2.5 text-right">Stock</th>
                <th className="px-2 py-2.5 text-right">
                  {activeMode === "BULK" ? "Wholesale" : "Single"} Rate
                </th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {products.map((product) => {
                const stock = Number(product.currentStock);
                const reorder = Number(product.reorderLevel);
                const outOfStock = stock <= 0;
                const lowStock = !outOfStock && stock <= reorder;
                const qtyInCart = cartQtyMap.get(product.id) ?? 0;
                const primaryPrice =
                  activeMode === "BULK"
                    ? product.suggestedBulkPrice
                    : product.suggestedSinglePrice;
                const altPrice =
                  activeMode === "BULK"
                    ? product.suggestedSinglePrice
                    : product.suggestedBulkPrice;

                return (
                  <tr
                    key={product.id}
                    className={`transition-colors ${
                      qtyInCart > 0
                        ? "bg-primary/5 hover:bg-primary/10"
                        : "hover:bg-muted/30"
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-foreground">{product.name}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {product.sku}
                        {product.nameBn ? ` · ${product.nameBn}` : ""}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 font-mono text-[11px] text-muted-foreground hidden sm:table-cell">
                      {product.barcode || "—"}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono font-bold">
                      <span
                        className={
                          outOfStock
                            ? "text-destructive"
                            : lowStock
                              ? "text-amber-500"
                              : "text-foreground"
                        }
                      >
                        {stock}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <div className="font-mono font-extrabold text-foreground">
                        {formatCurrency(primaryPrice)}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {activeMode === "BULK" ? "Single" : "Bulk"}: {formatCurrency(altPrice)}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Button
                        type="button"
                        size="xs"
                        variant={qtyInCart > 0 ? "primary" : "outline"}
                        disabled={outOfStock}
                        onClick={() => onAddProduct(product)}
                      >
                        <Plus className="size-3" />
                        {qtyInCart > 0 ? `Add (${qtyInCart})` : "Add"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

interface PosPaymentModalProps {
  open: boolean;
  onClose: () => void;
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

export function PosPaymentModal({
  open,
  onClose,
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
}: PosPaymentModalProps) {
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
    <NativeModal
      open={open}
      onClose={onClose}
      title="Complete Sale & Settlement"
      subtitle="Select customer, payment method, and partial or full Baki settlement."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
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
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <UserPlus className="size-3.5" />
                Quick Add Customer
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
            <div className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-1.5 text-xs">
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

        {/* Discount & Paid */}
        <div className="grid grid-cols-2 gap-3">
          <FieldWrapper label="Cart Discount (৳)">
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

        <div className="flex flex-wrap gap-2">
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

        {paidNum > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <FieldWrapper label="Payment Method">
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
            <FieldWrapper label="Reference / Trx ID">
              <Input
                placeholder="Optional"
                value={referenceNo}
                onChange={(e) => onReferenceNoChange(e.target.value)}
              />
            </FieldWrapper>
          </div>
        )}

        <FieldWrapper label="Invoice Notes">
          <Textarea
            rows={2}
            placeholder="Delivery note or invoice remark..."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </FieldWrapper>

        {isWalkIn && dueNum > 0.005 && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            Walk-in customers cannot purchase on Baki. Set Paid Now to {formatCurrency(netTotal)}.
          </div>
        )}

        {exceedsCreditLimit && (
          <div className="space-y-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs">
            <div className="flex items-start gap-2 font-medium text-warning-foreground">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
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
                  className="size-4 rounded border-border"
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

        {/* Totals Summary */}
        <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/20 p-3.5 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="font-mono">{formatCurrency(subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Discount</span>
            <span className="font-mono">-{formatCurrency(discountNum)}</span>
          </div>
          <div className="flex justify-between border-t border-border/70 pt-1.5 text-base font-extrabold">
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

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Back to Cart
          </Button>
          <Button
            type="button"
            disabled={!canSubmit || isSubmitting}
            loading={isSubmitting}
            onClick={onSubmit}
          >
            Confirm &amp; Print Invoice
          </Button>
        </div>
      </div>
    </NativeModal>
  );
}
