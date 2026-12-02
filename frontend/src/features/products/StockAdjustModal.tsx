"use client";

import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PackagePlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { NativeModal } from "@/components/shared/NativeModal";
import { SearchableSelect, type SearchableOption } from "@/components/shared/SearchableSelect";
import { ApiClientError } from "@/services/apiClient";
import { stockMovementsService } from "@/services/products.service";
import type { ProductRecord } from "@/types/api";

type AdjustmentKind = "OPENING_STOCK" | "STOCK_IN" | "DAMAGE_OUT" | "CORRECTION";

interface StockAdjustModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductRecord[];
  defaultProduct?: ProductRecord | null;
  canViewCost: boolean;
}

export function StockAdjustModal({
  open,
  onClose,
  products,
  defaultProduct,
  canViewCost,
}: StockAdjustModalProps) {
  const queryClient = useQueryClient();

  const [productId, setProductId] = useState(defaultProduct?.id ?? "");
  const [kind, setKind] = useState<AdjustmentKind>("OPENING_STOCK");
  const [qty, setQty] = useState("");
  const [unitCost, setUnitCost] = useState(
    defaultProduct?.weightedAvgCost && Number(defaultProduct.weightedAvgCost) > 0
      ? String(defaultProduct.weightedAvgCost)
      : "",
  );
  const [notes, setNotes] = useState("");

  const selectedProduct = products.find((p) => p.id === productId);

  const productOptions: SearchableOption[] = products.map((p) => ({
    value: p.id,
    label: p.name,
    sublabel: `${p.sku} · Current: ${Number(p.currentStock)} ${p.unitLabel}`,
  }));

  const adjustMutation = useMutation({
    mutationFn: () => {
      const rawQty = Number(qty);
      const qtyDelta = kind === "DAMAGE_OUT" ? -Math.abs(rawQty) : rawQty;
      return stockMovementsService.adjust({
        productId,
        adjustmentKind: kind,
        qtyDelta,
        unitCost:
          canViewCost && unitCost.trim() !== "" && qtyDelta > 0
            ? Number(unitCost)
            : undefined,
        notes: notes.trim(),
      });
    },
    onSuccess: (res) => {
      toast.success(
        `Stock updated: ${res.product.name} is now ${Number(res.product.currentStock)} ${res.product.unitLabel}`,
      );
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      void queryClient.invalidateQueries({ queryKey: ["business-reports"] });
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to adjust stock");
    },
  });

  const isNegativeAllowed = kind === "CORRECTION";

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title="Opening Stock & Stock Adjustment"
      subtitle="Add opening stock, record damaged/expired items, or apply an audited correction"
      maxWidthClass="max-w-lg"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!productId) {
            toast.error("Please select a product");
            return;
          }
          const numQty = Number(qty);
          if (!Number.isFinite(numQty) || numQty === 0) {
            toast.error("Quantity cannot be zero");
            return;
          }
          if (kind !== "CORRECTION" && numQty < 0) {
            toast.error("Please enter a positive quantity");
            return;
          }
          if (notes.trim().length < 2) {
            toast.error("Please enter a reason or note");
            return;
          }
          adjustMutation.mutate();
        }}
        className="space-y-3.5 text-xs"
      >
        <FieldWrapper label="Product" htmlFor="adj-product" required>
          <SearchableSelect
            options={productOptions}
            value={productId}
            onChange={(val) => {
              setProductId(val);
              const found = products.find((p) => p.id === val);
              if (found && Number(found.weightedAvgCost) > 0) {
                setUnitCost(String(found.weightedAvgCost));
              }
            }}
            placeholder="Select a product..."
            searchPlaceholder="Search product name or SKU..."
            ariaLabel="Select product for stock adjustment"
          />
        </FieldWrapper>

        {selectedProduct && (
          <div className="rounded-lg border border-border bg-secondary/30 px-3 py-2 flex items-center justify-between">
            <span className="text-muted-foreground">Current Stock:</span>
            <span className="font-mono font-bold text-foreground">
              {Number(selectedProduct.currentStock)} {selectedProduct.unitLabel}
            </span>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <FieldWrapper label="Adjustment Type" htmlFor="adj-kind" required>
            <Select
              id="adj-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as AdjustmentKind)}
            >
              <option value="OPENING_STOCK">Opening Stock (+)</option>
              <option value="STOCK_IN">Stock In / Found (+)</option>
              <option value="DAMAGE_OUT">Damage / Wastage (-)</option>
              <option value="CORRECTION">Audit Correction (+/-)</option>
            </Select>
          </FieldWrapper>

          <FieldWrapper
            label={
              kind === "DAMAGE_OUT"
                ? "Damaged Qty"
                : isNegativeAllowed
                  ? "Qty Change (+/-)"
                  : "Quantity to Add"
            }
            htmlFor="adj-qty"
            required
          >
            <Input
              id="adj-qty"
              type="number"
              step="0.001"
              min={isNegativeAllowed ? undefined : "0.001"}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder={isNegativeAllowed ? "e.g. 5 or -2" : "e.g. 50"}
            />
          </FieldWrapper>
        </div>

        {canViewCost && kind !== "DAMAGE_OUT" && (
          <FieldWrapper
            label="Unit Cost (৳) — Optional"
            htmlFor="adj-cost"
            hint="Updates weighted average cost when adding stock"
          >
            <Input
              id="adj-cost"
              type="number"
              step="0.01"
              min="0"
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
              placeholder="Leave blank to keep current avg cost"
            />
          </FieldWrapper>
        )}

        <FieldWrapper label="Reason / Audit Note" htmlFor="adj-notes" required>
          <Textarea
            id="adj-notes"
            required
            minLength={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              kind === "OPENING_STOCK"
                ? "e.g. Initial opening stock count"
                : kind === "DAMAGE_OUT"
                  ? "e.g. Broken / expired during storage"
                  : "e.g. Physical inventory audit adjustment"
            }
          />
        </FieldWrapper>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={adjustMutation.isPending}>
            <PackagePlus className="size-3.5" />
            Apply Stock Update
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}
