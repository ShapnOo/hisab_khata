"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { NativeModal } from "@/components/shared/NativeModal";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { formatDateTime } from "@/lib/utils";
import { stockMovementsService, type SaveProductPayload } from "@/services";
import type { CategoryRecord, ProductRecord, StockMovementRecord } from "@/types/api";

export interface ProductFormModalProps {
  open: boolean;
  editingProduct: ProductRecord | null;
  categories: CategoryRecord[];
  loading: boolean;
  onClose: () => void;
  onQuickAddCategory: (defaultParentId?: string | null) => void;
  onSubmit: (payload: SaveProductPayload) => void;
}

export function ProductFormModal({
  open,
  editingProduct,
  categories,
  loading,
  onClose,
  onQuickAddCategory,
  onSubmit,
}: ProductFormModalProps) {
  const [name, setName] = useState(editingProduct?.name ?? "");
  const [categoryId, setCategoryId] = useState(editingProduct?.categoryId ?? "");
  const [subcategoryId, setSubcategoryId] = useState(editingProduct?.subcategoryId ?? "");
  const [unitLabel, setUnitLabel] = useState(editingProduct?.unitLabel ?? "pc");
  const [suggestedSinglePrice, setSuggestedSinglePrice] = useState(
    editingProduct?.suggestedSinglePrice ?? "",
  );
  const [suggestedBulkPrice, setSuggestedBulkPrice] = useState(
    editingProduct?.suggestedBulkPrice ?? "",
  );
  const [showOptional, setShowOptional] = useState(false);
  const [sku, setSku] = useState(editingProduct?.sku ?? "");
  const [barcode, setBarcode] = useState(editingProduct?.barcode ?? "");
  const [reorderLevel, setReorderLevel] = useState(editingProduct?.reorderLevel ?? "5");
  const [minSinglePrice, setMinSinglePrice] = useState(editingProduct?.minSinglePrice ?? "");
  const [minBulkPrice, setMinBulkPrice] = useState(editingProduct?.minBulkPrice ?? "");

  const parentCategoryOptions = categories
    .filter((c) => !c.parentId)
    .map((c) => ({
      value: c.id,
      label: c.name,
    }));

  const subcategoryOptions = categories
    .filter((c) => Boolean(categoryId) && c.parentId === categoryId)
    .map((c) => ({
      value: c.id,
      label: c.name,
    }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name: name.trim(),
      categoryId: categoryId || null,
      subcategoryId: subcategoryId || null,
      unitLabel,
      suggestedSinglePrice: Number(suggestedSinglePrice),
      suggestedBulkPrice: Number(suggestedBulkPrice),
      ...(sku.trim() ? { sku: sku.trim() } : editingProduct ? {} : { sku: null }),
      barcode: barcode.trim() || null,
      reorderLevel: Number(reorderLevel || 5),
      minSinglePrice: minSinglePrice ? Number(minSinglePrice) : null,
      minBulkPrice: minBulkPrice ? Number(minBulkPrice) : null,
    });
  };

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title={editingProduct ? `Edit Product: ${editingProduct.name}` : "Add New Product"}
      subtitle="Simple piece-based setup with suggested Single & Wholesale prices."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        <FieldWrapper label="Product Name" htmlFor="prod-name" required>
          <Input
            id="prod-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Samsung 25W Adapter"
          />
        </FieldWrapper>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FieldWrapper label="Category (Optional)">
            <SearchableSelect
              options={parentCategoryOptions}
              value={categoryId}
              onChange={(nextId) => {
                setCategoryId(nextId);
                setSubcategoryId("");
              }}
              clearable
              placeholder="Select category..."
              quickAddLabel="Quick Add Category"
              onQuickAdd={() => onQuickAddCategory(null)}
            />
          </FieldWrapper>

          <FieldWrapper label="Subcategory (Optional)">
            <SearchableSelect
              options={subcategoryOptions}
              value={subcategoryId}
              onChange={setSubcategoryId}
              clearable
              disabled={!categoryId}
              placeholder={categoryId ? "Select subcategory..." : "Pick category first"}
              quickAddLabel={categoryId ? "Quick Add Subcategory" : undefined}
              onQuickAdd={categoryId ? () => onQuickAddCategory(categoryId) : undefined}
            />
          </FieldWrapper>

          <FieldWrapper label="Counting Unit" htmlFor="prod-unit" required>
            <Select
              id="prod-unit"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
            >
              <option value="pc">pc (Piece)</option>
              <option value="kg">kg (Kilogram)</option>
              <option value="ltr">ltr (Litre)</option>
              <option value="mtr">mtr (Metre)</option>
            </Select>
          </FieldWrapper>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-muted/30 border border-border/70">
          <FieldWrapper
            label="Single Sale Price (Suggested)"
            htmlFor="prod-single-price"
            hint="Default rate suggested during Single sale"
            required
          >
            <Input
              id="prod-single-price"
              type="number"
              step="0.01"
              min="0"
              required
              value={suggestedSinglePrice}
              onChange={(e) => setSuggestedSinglePrice(e.target.value)}
              placeholder="0.00"
            />
          </FieldWrapper>

          <FieldWrapper
            label="Wholesale / Bulk Price (Suggested)"
            htmlFor="prod-bulk-price"
            hint="Default rate suggested during Wholesale sale"
            required
          >
            <Input
              id="prod-bulk-price"
              type="number"
              step="0.01"
              min="0"
              required
              value={suggestedBulkPrice}
              onChange={(e) => setSuggestedBulkPrice(e.target.value)}
              placeholder="0.00"
            />
          </FieldWrapper>
        </div>

        <button
          type="button"
          onClick={() => setShowOptional((v) => !v)}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-primary hover:underline"
        >
          {showOptional ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          Optional Details (SKU, Barcode, Low Stock Alert, Floor Prices)
        </button>

        {showOptional && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-border/60 bg-muted/20">
            <FieldWrapper
              label="SKU (Auto if blank)"
              htmlFor="prod-sku"
              hint="Leave empty to auto-generate"
            >
              <Input
                id="prod-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="HK-AUTO"
              />
            </FieldWrapper>

            <FieldWrapper label="Barcode (Optional)" htmlFor="prod-barcode">
              <Input
                id="prod-barcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Scan or type barcode"
              />
            </FieldWrapper>

            <FieldWrapper label="Low Stock Alert Qty" htmlFor="prod-reorder">
              <Input
                id="prod-reorder"
                type="number"
                step="0.001"
                min="0"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
              />
            </FieldWrapper>

            <div className="grid grid-cols-2 gap-2">
              <FieldWrapper label="Min Single" htmlFor="prod-min-single">
                <Input
                  id="prod-min-single"
                  type="number"
                  step="0.01"
                  min="0"
                  value={minSinglePrice}
                  onChange={(e) => setMinSinglePrice(e.target.value)}
                  placeholder="Optional"
                />
              </FieldWrapper>
              <FieldWrapper label="Min Bulk" htmlFor="prod-min-bulk">
                <Input
                  id="prod-min-bulk"
                  type="number"
                  step="0.01"
                  min="0"
                  value={minBulkPrice}
                  onChange={(e) => setMinBulkPrice(e.target.value)}
                  placeholder="Optional"
                />
              </FieldWrapper>
            </div>
          </div>
        )}

        <div className="pt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            {editingProduct ? "Save Product" : "Add Product"}
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}

export function QuickCategoryModal({
  open,
  parentCategories = [],
  defaultParentId = null,
  loading,
  onClose,
  onSubmit,
}: {
  open: boolean;
  parentCategories?: CategoryRecord[];
  defaultParentId?: string | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: { name: string; parentId: string | null }) => void;
}) {
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState(defaultParentId ?? "");
  const isSub = Boolean(parentId);

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title={isSub ? "Quick Add Subcategory" : "Quick Add Category"}
      maxWidthClass="max-w-sm"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({ name: name.trim(), parentId: parentId || null });
        }}
        className="space-y-3.5 text-xs"
      >
        {parentCategories.length > 0 && (
          <FieldWrapper label="Parent Category (Optional)" htmlFor="quick-cat-parent">
            <Select
              id="quick-cat-parent"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
            >
              <option value="">Main Category (Top-Level)</option>
              {parentCategories
                .filter((p) => !p.parentId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    Subcategory of: {p.name}
                  </option>
                ))}
            </Select>
          </FieldWrapper>
        )}

        <FieldWrapper
          label={isSub ? "Subcategory Name" : "Category Name"}
          htmlFor="quick-cat-name"
          required
        >
          <Input
            id="quick-cat-name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isSub ? "e.g. USB-C Cables" : "e.g. Mobile Chargers"}
          />
        </FieldWrapper>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            {isSub ? "Save Subcategory" : "Save Category"}
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}

export function ProductStockHistoryModal({
  product,
  onClose,
}: {
  product: ProductRecord | null;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);

  const movementsQuery = useQuery({
    queryKey: ["stock-movements", product?.id, page],
    queryFn: () =>
      stockMovementsService.list({
        productId: product!.id,
        page,
        limit: 10,
      }),
    enabled: Boolean(product),
  });

  const columns: DataTableColumn<StockMovementRecord>[] = [
    {
      key: "date",
      header: "Date",
      render: (m) => (
        <span className="text-muted-foreground whitespace-nowrap">
          {formatDateTime(m.createdAt)}
        </span>
      ),
    },
    {
      key: "type",
      header: "Movement",
      render: (m) => (
        <Badge
          variant={
            m.movementType === "PURCHASE_IN" || m.movementType === "SALE_VOID_IN"
              ? "success"
              : "info"
          }
        >
          {m.movementType}
        </Badge>
      ),
    },
    {
      key: "delta",
      header: "Qty Change",
      align: "right",
      render: (m) => (
        <span className="font-bold">
          {Number(m.qtyDelta) > 0 ? `+${Number(m.qtyDelta)}` : Number(m.qtyDelta)} {m.unitLabel}
        </span>
      ),
    },
    {
      key: "balance",
      header: "Balance After",
      align: "right",
      render: (m) => (
        <span className="font-semibold">
          {Number(m.balanceAfter)} {m.unitLabel}
        </span>
      ),
    },
    {
      key: "actor",
      header: "By",
      render: (m) => <span className="text-muted-foreground">{m.actorName ?? "System"}</span>,
    },
  ];

  return (
    <NativeModal
      open={Boolean(product)}
      onClose={onClose}
      title={`Stock History: ${product?.name ?? ""}`}
      subtitle={`Current Stock: ${Number(product?.currentStock ?? 0)} ${product?.unitLabel ?? "pc"}`}
      maxWidthClass="max-w-3xl"
    >
      <DataTable
        ariaLabel="Product stock movement history"
        columns={columns}
        rows={movementsQuery.data?.data ?? []}
        rowKey={(m) => m.id}
        isLoading={movementsQuery.isLoading}
        emptyMessage="No stock movements yet. Stock-in purchases will appear here."
        pagination={movementsQuery.data?.meta}
        onPageChange={setPage}
      />
    </NativeModal>
  );
}
