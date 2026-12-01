"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Lock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { NativeModal } from "@/components/shared/NativeModal";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { formatDateTime } from "@/lib/utils";
import { stockMovementsService, type SaveProductPayload } from "@/services";
import type {
  BrandRecord,
  CategoryRecord,
  ProductRecord,
  StockMovementRecord,
} from "@/types/api";

export interface ProductFormModalProps {
  open: boolean;
  editingProduct: ProductRecord | null;
  categories: CategoryRecord[];
  brands?: BrandRecord[];
  loading: boolean;
  onClose: () => void;
  onQuickAddCategory: (defaultParentId?: string | null) => void;
  onQuickAddBrand?: () => void;
  onSubmit: (payload: SaveProductPayload) => void;
}

export function ProductFormModal({
  open,
  editingProduct,
  categories,
  brands = [],
  loading,
  onClose,
  onQuickAddCategory,
  onQuickAddBrand,
  onSubmit,
}: ProductFormModalProps) {
  const [name, setName] = useState(editingProduct?.name ?? "");
  const [nameBn, setNameBn] = useState(editingProduct?.nameBn ?? "");
  const [categoryId, setCategoryId] = useState(editingProduct?.categoryId ?? "");
  const [subcategoryId, setSubcategoryId] = useState(editingProduct?.subcategoryId ?? "");
  const [brandId, setBrandId] = useState(editingProduct?.brandId ?? "");
  const [unitLabel, setUnitLabel] = useState(editingProduct?.unitLabel ?? "pc");
  const [suggestedSinglePrice, setSuggestedSinglePrice] = useState(
    editingProduct?.suggestedSinglePrice ?? "",
  );
  const [suggestedBulkPrice, setSuggestedBulkPrice] = useState(
    editingProduct?.suggestedBulkPrice ?? "",
  );
  const [showOptional, setShowOptional] = useState(false);
  const [reorderLevel, setReorderLevel] = useState(editingProduct?.reorderLevel ?? "5");
  const [minSinglePrice, setMinSinglePrice] = useState(editingProduct?.minSinglePrice ?? "");
  const [minBulkPrice, setMinBulkPrice] = useState(editingProduct?.minBulkPrice ?? "");

  const parentCategoryOptions = categories
    .filter((c) => !c.parentId)
    .map((c) => ({ value: c.id, label: c.name }));

  const subcategoryOptions = categories
    .filter((c) => Boolean(categoryId) && c.parentId === categoryId)
    .map((c) => ({ value: c.id, label: c.name }));

  const brandOptions = brands.map((b) => ({ value: b.id, label: b.name }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name: name.trim(),
      nameBn: nameBn.trim() || null,
      categoryId: categoryId || null,
      subcategoryId: subcategoryId || null,
      brandId: brandId || null,
      unitLabel,
      suggestedSinglePrice: Number(suggestedSinglePrice),
      suggestedBulkPrice: Number(suggestedBulkPrice),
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
      subtitle="Piece-based setup with immutable auto SKU/Barcode and optional Bengali naming"
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Identity Section */}
        <div className="space-y-3 rounded-xl border border-border/80 bg-card p-3.5">
          <div>
            <h4 className="font-extrabold text-sm text-foreground">Identity</h4>
            <p className="text-[11px] text-muted-foreground">
              Powers search, barcode lookup, catalog naming, and category defaults.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldWrapper label="NAME" htmlFor="prod-name" required>
              <Input
                id="prod-name"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter product name"
              />
            </FieldWrapper>

            <FieldWrapper label="NAME (BENGALI)" htmlFor="prod-name-bn">
              <Input
                id="prod-name-bn"
                value={nameBn}
                onChange={(e) => setNameBn(e.target.value)}
                placeholder="Enter product name in Bengali (optional)"
              />
            </FieldWrapper>

            <FieldWrapper
              label="SKU (View-only)"
              htmlFor="prod-sku"
              hint="Auto-generated & unchangeable"
            >
              <Input
                id="prod-sku"
                readOnly
                disabled
                value={editingProduct ? editingProduct.sku : "Auto-generated on save"}
                rightSlot={<Lock className="size-3.5 text-muted-foreground" />}
                className="font-mono bg-muted/60 text-muted-foreground cursor-not-allowed"
              />
            </FieldWrapper>

            <FieldWrapper
              label="BARCODE (View-only)"
              htmlFor="prod-barcode"
              hint="Auto-generated & unchangeable"
            >
              <Input
                id="prod-barcode"
                readOnly
                disabled
                value={
                  editingProduct ? (editingProduct.barcode ?? "—") : "Auto-generated on save"
                }
                rightSlot={<Lock className="size-3.5 text-muted-foreground" />}
                className="font-mono bg-muted/60 text-muted-foreground cursor-not-allowed"
              />
            </FieldWrapper>

            <FieldWrapper label="CATEGORY (Optional)">
              <SearchableSelect
                options={parentCategoryOptions}
                value={categoryId}
                onChange={(nextId) => {
                  setCategoryId(nextId);
                  setSubcategoryId("");
                }}
                clearable
                placeholder="Select Category"
                quickAddLabel="Quick Add Category"
                onQuickAdd={() => onQuickAddCategory(null)}
              />
            </FieldWrapper>

            <FieldWrapper label="SUB CATEGORY (Optional)">
              <SearchableSelect
                options={subcategoryOptions}
                value={subcategoryId}
                onChange={setSubcategoryId}
                clearable
                disabled={!categoryId}
                placeholder={categoryId ? "Select Sub Category" : "Select Category first"}
                quickAddLabel={categoryId ? "Quick Add Subcategory" : undefined}
                onQuickAdd={categoryId ? () => onQuickAddCategory(categoryId) : undefined}
              />
            </FieldWrapper>

            <FieldWrapper label="BRAND (Optional)">
              <SearchableSelect
                options={brandOptions}
                value={brandId}
                onChange={setBrandId}
                clearable
                placeholder="Select Brand"
                quickAddLabel={onQuickAddBrand ? "Quick Add Brand" : undefined}
                onQuickAdd={onQuickAddBrand}
              />
            </FieldWrapper>

            <FieldWrapper label="COUNTING UNIT" htmlFor="prod-unit" required>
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
        </div>

        {/* Suggested Prices */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/30 border border-border/70">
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
          Optional Stock &amp; Floor Settings (Low Stock Alert, Min Single / Bulk)
        </button>

        {showOptional && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl border border-border/60 bg-muted/20">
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

            <FieldWrapper label="Min Single (Optional)" htmlFor="prod-min-single">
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

            <FieldWrapper label="Min Bulk (Optional)" htmlFor="prod-min-bulk">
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

export function QuickBrandModal({
  open,
  loading,
  onClose,
  onSubmit,
}: {
  open: boolean;
  loading: boolean;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState("");

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title="Quick Add Brand"
      maxWidthClass="max-w-sm"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(name.trim());
        }}
        className="space-y-3.5 text-xs"
      >
        <FieldWrapper label="Brand Name" htmlFor="quick-brand-name" required>
          <Input
            id="quick-brand-name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Samsung, Anker, Baseus"
          />
        </FieldWrapper>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            Save Brand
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
  const [movementType, setMovementType] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const movementsQuery = useQuery({
    queryKey: ["stock-movements", product?.id, { page, movementType, fromDate, toDate }],
    queryFn: () =>
      stockMovementsService.list({
        productId: product!.id,
        page,
        limit: 10,
        movementType: movementType || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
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
      maxWidthClass="max-w-5xl"
    >
      <DataTable
        ariaLabel="Product stock movement history"
        columns={columns}
        rows={movementsQuery.data?.data ?? []}
        rowKey={(m) => m.id}
        isLoading={movementsQuery.isLoading}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Movement type"
              value={movementType}
              onChange={(e) => {
                setMovementType(e.target.value);
                setPage(1);
              }}
              className="w-44 h-9"
            >
              <option value="">All Movements</option>
              <option value="PURCHASE_IN">Stock In (+)</option>
              <option value="SALE_OUT">Sale Out (-)</option>
              <option value="PURCHASE_VOID_OUT">Receive Void (-)</option>
              <option value="SALE_VOID_IN">Sale Void (+)</option>
              <option value="ADJUSTMENT">Adjustment</option>
            </Select>
            <div className="w-36">
              <DatePicker
                value={fromDate}
                onChange={(val) => {
                  setFromDate(val);
                  setPage(1);
                }}
                placeholder="From date"
                clearable
              />
            </div>
            <div className="w-36">
              <DatePicker
                value={toDate}
                onChange={(val) => {
                  setToDate(val);
                  setPage(1);
                }}
                placeholder="To date"
                clearable
              />
            </div>
            {(movementType || fromDate || toDate) && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  setMovementType("");
                  setFromDate("");
                  setToDate("");
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>
        }
        emptyMessage="No stock movements match the selected filters."
        pagination={movementsQuery.data?.meta}
        onPageChange={setPage}
      />
    </NativeModal>
  );
}
