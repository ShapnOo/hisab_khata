"use client";

import React, { useRef } from "react";
import { PackagePlus, Paperclip, Plus, Trash2, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldWrapper, Input, Select } from "@/components/ui/FormField";
import { SearchableSelect, type SearchableOption } from "@/components/shared/SearchableSelect";
import { formatCurrency } from "@/lib/utils";
import type { PaymentMethod, ProductRecord } from "@/types/api";

export interface DraftPurchaseLine {
  rowKey: string;
  productId: string;
  qty: string;
  unitCost: string;
  suggestedSinglePrice: string;
  suggestedBulkPrice: string;
}

export function PurchaseItemsEditor({
  lines,
  productOptions,
  productsById,
  canQuickAddProduct,
  onAddRow,
  onRemoveRow,
  onChangeRow,
  onQuickAddProduct,
  onHeaderQuickAddProduct,
}: {
  lines: DraftPurchaseLine[];
  productOptions: SearchableOption[];
  productsById: Map<string, ProductRecord>;
  canQuickAddProduct: boolean;
  onAddRow: () => void;
  onRemoveRow: (rowKey: string) => void;
  onChangeRow: (rowKey: string, patch: Partial<DraftPurchaseLine>) => void;
  onQuickAddProduct: (rowKey: string) => void;
  onHeaderQuickAddProduct: () => void;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2">
        <div>
          <CardTitle>Products to Stock In ({lines.length})</CardTitle>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Set Purchase Price, Single Sale Price &amp; Wholesale Price — latest receive updates product rates automatically
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {canQuickAddProduct && (
            <Button type="button" variant="outline" size="xs" onClick={onHeaderQuickAddProduct}>
              <PackagePlus className="size-3.5" />
              Quick Add Product
            </Button>
          )}
          <Button type="button" variant="soft" size="xs" onClick={onAddRow}>
            <Plus className="size-3.5" />
            Add Row
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="space-y-3">
          {lines.map((line, index) => {
            const product = line.productId ? productsById.get(line.productId) : undefined;
            const qtyNum = Number(line.qty);
            const costNum = Number(line.unitCost);
            const singleNum = Number(line.suggestedSinglePrice);
            const bulkNum = Number(line.suggestedBulkPrice);
            const lineTotal =
              Number.isFinite(qtyNum) && Number.isFinite(costNum) && qtyNum > 0 && costNum >= 0
                ? qtyNum * costNum
                : 0;
            const hasMarginPreview =
              line.unitCost !== "" &&
              Number.isFinite(costNum) &&
              line.suggestedSinglePrice !== "" &&
              Number.isFinite(singleNum) &&
              line.suggestedBulkPrice !== "" &&
              Number.isFinite(bulkNum);

            return (
              <div
                key={line.rowKey}
                className="space-y-2.5 rounded-xl border border-border bg-secondary/15 p-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                  <div className="md:col-span-5">
                    <FieldWrapper label={`Product #${index + 1}`} required>
                      <SearchableSelect
                        options={productOptions}
                        value={line.productId}
                        onChange={(productId) => onChangeRow(line.rowKey, { productId })}
                        placeholder="Select product..."
                        searchPlaceholder="Search product or SKU..."
                        quickAddLabel={canQuickAddProduct ? "+ Quick Add Product" : undefined}
                        onQuickAdd={
                          canQuickAddProduct ? () => onQuickAddProduct(line.rowKey) : undefined
                        }
                      />
                    </FieldWrapper>
                  </div>

                  <div className="md:col-span-2">
                    <FieldWrapper
                      label={`Qty (${product?.unitLabel || "pc"})`}
                      htmlFor={`qty-${line.rowKey}`}
                      required
                    >
                      <Input
                        id={`qty-${line.rowKey}`}
                        type="number"
                        step="any"
                        min="0.001"
                        required
                        value={line.qty}
                        onChange={(e) => onChangeRow(line.rowKey, { qty: e.target.value })}
                        placeholder="0"
                        className="text-right tabular-nums"
                      />
                    </FieldWrapper>
                  </div>

                  <div className="md:col-span-2">
                    <FieldWrapper
                      label="Purchase Price (৳)"
                      htmlFor={`cost-${line.rowKey}`}
                      required
                    >
                      <Input
                        id={`cost-${line.rowKey}`}
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={line.unitCost}
                        onChange={(e) => onChangeRow(line.rowKey, { unitCost: e.target.value })}
                        placeholder="0.00"
                        className="text-right tabular-nums"
                      />
                    </FieldWrapper>
                  </div>

                  <div className="md:col-span-2 flex flex-col justify-end">
                    <span className="text-[11px] font-semibold text-muted-foreground mb-1">
                      Line Total
                    </span>
                    <div className="h-9 rounded-xl border border-border bg-card px-2.5 flex items-center justify-end font-bold tabular-nums text-xs">
                      {formatCurrency(lineTotal)}
                    </div>
                  </div>

                  <div className="md:col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={lines.length === 1}
                      aria-label="Remove item row"
                      onClick={() => onRemoveRow(line.rowKey)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-border/50 items-end">
                  <FieldWrapper
                    label="Single Sale Price (৳)"
                    htmlFor={`single-${line.rowKey}`}
                    required
                  >
                    <Input
                      id={`single-${line.rowKey}`}
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={line.suggestedSinglePrice}
                      onChange={(e) =>
                        onChangeRow(line.rowKey, { suggestedSinglePrice: e.target.value })
                      }
                      placeholder="Retail pc rate"
                      className="text-right tabular-nums"
                    />
                  </FieldWrapper>

                  <FieldWrapper
                    label="Wholesale Price (৳)"
                    htmlFor={`bulk-${line.rowKey}`}
                    required
                  >
                    <Input
                      id={`bulk-${line.rowKey}`}
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={line.suggestedBulkPrice}
                      onChange={(e) =>
                        onChangeRow(line.rowKey, { suggestedBulkPrice: e.target.value })
                      }
                      placeholder="Wholesale pc rate"
                      className="text-right tabular-nums"
                    />
                  </FieldWrapper>

                  <div className="flex flex-col justify-end">
                    <span className="text-[11px] font-semibold text-muted-foreground mb-1">
                      Unit Margin Preview
                    </span>
                    <div className="h-9 rounded-xl border border-border/70 bg-muted/30 px-2.5 flex items-center justify-between text-[11px] tabular-nums">
                      {hasMarginPreview ? (
                        <>
                          <span
                            className={
                              singleNum - costNum >= 0
                                ? "font-semibold text-emerald-600 dark:text-emerald-400"
                                : "font-semibold text-destructive"
                            }
                          >
                            S: {singleNum - costNum >= 0 ? "+" : ""}
                            {formatCurrency(singleNum - costNum)}
                          </span>
                          <span
                            className={
                              bulkNum - costNum >= 0
                                ? "font-semibold text-primary"
                                : "font-semibold text-destructive"
                            }
                          >
                            W: {bulkNum - costNum >= 0 ? "+" : ""}
                            {formatCurrency(bulkNum - costNum)}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Updates product rates</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <Button type="button" variant="outline" size="sm" onClick={onAddRow} className="w-full">
          <Plus className="size-3.5" />
          Add Another Product
        </Button>
      </CardContent>
    </Card>
  );
}

export function PurchaseAttachmentsCard({
  files,
  onAddFiles,
  onRemoveFile,
}: {
  files: File[];
  onAddFiles: (incoming: File[]) => void;
  onRemoveFile: (index: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Paperclip className="size-4 text-primary" />
          Challan / Bill Attachments
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div
          onClick={() => inputRef.current?.click()}
          className="cursor-pointer rounded-xl border-2 border-dashed border-border hover:border-primary/50 bg-secondary/20 px-4 py-5 text-center transition-colors"
        >
          <Upload className="size-5 mx-auto text-primary mb-1.5" />
          <p className="font-semibold text-foreground">Click to attach challan photos or PDFs</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Supports JPG, PNG, WebP, and PDF files
          </p>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            className="hidden"
            onChange={(e) => {
              const chosen = Array.from(e.target.files ?? []);
              if (chosen.length > 0) {
                onAddFiles(chosen);
              }
              e.target.value = "";
            }}
          />
        </div>

        {files.length > 0 && (
          <div className="space-y-1.5">
            {files.map((file, idx) => (
              <div
                key={`${file.name}-${file.size}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate text-foreground">{file.name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {(file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => onRemoveFile(idx)}
                  className="size-7 shrink-0"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "CASH", label: "Cash" },
  { value: "BKASH", label: "bKash" },
  { value: "NAGAD", label: "Nagad" },
  { value: "BANK", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
];

export function PurchasePaymentSummaryCard({
  grandTotal,
  paidAmount,
  paymentMethod,
  paymentReferenceNo,
  isSubmitting,
  canSubmit,
  onPaidAmountChange,
  onMethodChange,
  onRefChange,
}: {
  grandTotal: number;
  paidAmount: string;
  paymentMethod: PaymentMethod;
  paymentReferenceNo: string;
  isSubmitting: boolean;
  canSubmit: boolean;
  onPaidAmountChange: (value: string) => void;
  onMethodChange: (method: PaymentMethod) => void;
  onRefChange: (ref: string) => void;
}) {
  const paidNum = Math.max(0, Number(paidAmount) || 0);
  const clampedPaid = Math.min(paidNum, grandTotal);
  const remainingDue = Math.max(0, grandTotal - clampedPaid);
  const payModeBadge =
    grandTotal <= 0 || clampedPaid <= 0
      ? { label: "DUE (Full Baki)", variant: "warning" as const }
      : remainingDue <= 0.001
        ? { label: "PAID (Full)", variant: "success" as const }
        : { label: "PARTIAL", variant: "amber" as const };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>Receive Total &amp; Payment</CardTitle>
        <Badge variant={payModeBadge.variant}>{payModeBadge.label}</Badge>
      </CardHeader>
      <CardContent className="space-y-3.5 text-xs">
        <div className="rounded-xl bg-secondary/40 border border-border p-3 space-y-1.5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Total Receive Amount</span>
            <span className="font-bold text-foreground tabular-nums text-sm">
              {formatCurrency(grandTotal)}
            </span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Remaining Supplier Due</span>
            <Badge variant={remainingDue > 0 ? "amber" : "success"}>
              {formatCurrency(remainingDue)}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="soft"
            size="xs"
            onClick={() => onPaidAmountChange(grandTotal.toFixed(2))}
          >
            Full Paid
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onPaidAmountChange((grandTotal * 0.5).toFixed(2))}
          >
            Partial (50%)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onPaidAmountChange("0")}
          >
            Full Due (Baki)
          </Button>
        </div>

        <FieldWrapper label="Paid Now (৳)" htmlFor="stk-paid-now">
          <Input
            id="stk-paid-now"
            type="number"
            step="0.01"
            min="0"
            max={grandTotal > 0 ? grandTotal : undefined}
            value={paidAmount}
            onChange={(e) => onPaidAmountChange(e.target.value)}
            placeholder="0.00"
            className="text-right tabular-nums font-bold"
          />
        </FieldWrapper>

        {paidNum > 0 && (
          <div className="space-y-3 pt-1">
            <FieldWrapper label="Payment Method" htmlFor="stk-method">
              <Select
                id="stk-method"
                value={paymentMethod}
                onChange={(e) => onMethodChange(e.target.value as PaymentMethod)}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </FieldWrapper>

            <FieldWrapper label="Payment Reference" htmlFor="stk-ref">
              <Input
                id="stk-ref"
                value={paymentReferenceNo}
                onChange={(e) => onRefChange(e.target.value)}
                placeholder="TrxID, slip, or cheque no"
              />
            </FieldWrapper>
          </div>
        )}

        <Button
          type="submit"
          size="md"
          loading={isSubmitting}
          disabled={!canSubmit}
          className="w-full"
        >
          Save Stock-In Receive
        </Button>
        {!canSubmit && (
          <p className="text-[11px] text-center text-muted-foreground">
            Select a supplier and at least 1 product to enable saving.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
