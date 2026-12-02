"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FolderTree, History, Package, PackagePlus, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import {
  ProductFormModal,
  ProductStockHistoryModal,
  QuickBrandModal,
  QuickCategoryModal,
} from "@/features/products/ProductModals";
import { StockAdjustModal } from "@/features/products/StockAdjustModal";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency, getUrlSearchParam } from "@/lib/utils";
import {
  brandsService,
  categoriesService,
  productsService,
  type SaveProductPayload,
} from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { ProductRecord } from "@/types/api";

export default function ProductsPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() => getUrlSearchParam("search"));
  const debouncedSearch = useDebouncedValue(search, 250);
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [isActiveFilter, setIsActiveFilter] = useState<"" | "true" | "false">("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name_asc" | "name_desc">("newest");

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [adjustState, setAdjustState] = useState<{
    open: boolean;
    product: ProductRecord | null;
  }>({ open: false, product: null });
  const [quickCatState, setQuickCatState] = useState<{
    open: boolean;
    defaultParentId: string | null;
  }>({ open: false, defaultParentId: null });
  const [quickBrandOpen, setQuickBrandOpen] = useState(false);
  const [historyProduct, setHistoryProduct] = useState<ProductRecord | null>(null);

  const canCreate = hasPermission("products:create");
  const canUpdate = hasPermission("products:update");
  const canViewCost = hasPermission("inventory:view_cost");

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesService.list({ limit: 100, activeOnly: true }),
  });

  const brandsQuery = useQuery({
    queryKey: ["brands"],
    queryFn: () => brandsService.list({ limit: 100, activeOnly: true }),
  });

  const productsQuery = useQuery({
    queryKey: [
      "products",
      { page, search: debouncedSearch, categoryId, subcategoryId, brandId, isActiveFilter, lowStockOnly, sortBy },
    ],
    queryFn: () =>
      productsService.list({
        page,
        limit: 25,
        search: debouncedSearch.trim() || undefined,
        categoryId: categoryId || undefined,
        subcategoryId: subcategoryId || undefined,
        brandId: brandId || undefined,
        isActive: isActiveFilter || undefined,
        lowStockOnly,
        sortBy,
      }),
  });

  const saveProductMutation = useMutation({
    mutationFn: (payload: SaveProductPayload) =>
      editingProduct
        ? productsService.update(editingProduct.id, payload)
        : productsService.create(payload),
    onSuccess: () => {
      toast.success(editingProduct ? "Product updated" : "Product added");
      setFormOpen(false);
      setEditingProduct(null);
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Save failed"),
  });

  const quickCatMutation = useMutation({
    mutationFn: (payload: { name: string; parentId: string | null }) =>
      categoriesService.create(payload),
    onSuccess: () => {
      toast.success("Saved cleanly");
      setQuickCatState({ open: false, defaultParentId: null });
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Failed to save"),
  });

  const quickBrandMutation = useMutation({
    mutationFn: (name: string) => brandsService.create({ name }),
    onSuccess: () => {
      toast.success("Brand saved cleanly");
      setQuickBrandOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["brands"] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Failed to save brand"),
  });

  const allCategories = categoriesQuery.data?.data ?? [];
  const allBrands = brandsQuery.data?.data ?? [];

  const categoryOptions = allCategories
    .filter((c) => !c.parentId)
    .map((c) => ({ value: c.id, label: c.name }));
  const subcategoryOptions = allCategories
    .filter((c) => Boolean(c.parentId) && (!categoryId || c.parentId === categoryId))
    .map((c) => ({ value: c.id, label: c.name, sublabel: c.parentName ?? undefined }));
  const brandOptions = allBrands.map((b) => ({ value: b.id, label: b.name }));

  const columns: DataTableColumn<ProductRecord>[] = [
    {
      key: "product",
      header: "Product",
      render: (p) => (
        <div>
          <div className="font-bold text-foreground">
            {p.name}
            {p.nameBn && (
              <span className="ml-1.5 font-normal text-[11px] text-muted-foreground">
                ({p.nameBn})
              </span>
            )}
          </div>
          <div className="text-[10px] text-muted-foreground font-mono">
            {p.sku}
            {p.barcode ? ` · ${p.barcode}` : ""}
            {p.brandName ? ` · ${p.brandName}` : ""}
            {p.categoryName ? ` · ${p.categoryName}` : ""}
            {p.subcategoryName ? ` > ${p.subcategoryName}` : ""}
          </div>
        </div>
      ),
    },
    {
      key: "stock",
      header: "Stock",
      align: "right",
      render: (p) => {
        const qty = Number(p.currentStock);
        return (
          <div className="inline-flex items-center gap-1.5">
            {p.isLowStock && (
              <Badge variant={qty === 0 ? "destructive" : "warning"}>
                <AlertTriangle className="size-2.5" />
                {qty === 0 ? "Out" : "Low"}
              </Badge>
            )}
            <span className="font-extrabold text-foreground">
              {qty} {p.unitLabel}
            </span>
          </div>
        );
      },
    },
    {
      key: "singlePrice",
      header: "Single Price",
      align: "right",
      render: (p) => (
        <span className="font-bold text-foreground">{formatCurrency(p.suggestedSinglePrice)}</span>
      ),
    },
    {
      key: "bulkPrice",
      header: "Wholesale Price",
      align: "right",
      render: (p) => (
        <span className="font-bold text-primary">{formatCurrency(p.suggestedBulkPrice)}</span>
      ),
    },
    ...(canViewCost
      ? [
          {
            key: "avgCost",
            header: "Avg Cost",
            align: "right" as const,
            render: (p: ProductRecord) => (
              <span className="text-muted-foreground font-semibold">
                {formatCurrency(p.weightedAvgCost ?? "0")}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <div className="inline-flex items-center gap-1.5">
          <Button variant="ghost" size="xs" onClick={() => setHistoryProduct(p)}>
            <History className="size-3" /> History
          </Button>
          {canUpdate && (
            <>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setAdjustState({ open: true, product: p })}
                title="Add opening stock or adjust stock"
              >
                <PackagePlus className="size-3" /> Stock
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  setEditingProduct(p);
                  setFormOpen(true);
                }}
              >
                <Pencil className="size-3" /> Edit
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Package}
        title="Product Catalog (Single & Wholesale)"
        subtitle="Immutable SKU/Barcode with Bengali naming, Categories, Brands, and suggested Single & Wholesale rates."
        actions={
          <>
            <Link
              href="/categories"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 h-8 text-xs font-bold text-foreground hover:bg-secondary/60 transition-colors"
            >
              <FolderTree className="size-3.5" />
              Categories &amp; Brands
            </Link>
            {canUpdate && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAdjustState({ open: true, product: null })}
              >
                <PackagePlus className="size-3.5" /> Opening / Adjust Stock
              </Button>
            )}
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingProduct(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="size-3.5" /> Add Product
              </Button>
            )}
          </>
        }
      />

      <DataTable
        ariaLabel="Products catalog table"
        columns={columns}
        rows={productsQuery.data?.data ?? []}
        rowKey={(p) => p.id}
        isLoading={productsQuery.isLoading}
        emptyMessage="No products yet. Click Add Product to create your first item."
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search name, Bengali name, SKU, or barcode..."
        filters={
          <>
            <SearchableSelect
              className="w-40"
              options={categoryOptions}
              value={categoryId}
              onChange={(val) => {
                setCategoryId(val);
                setSubcategoryId("");
                setPage(1);
              }}
              clearable
              placeholder="All categories..."
              quickAddLabel="Quick Add Category"
              onQuickAdd={
                canCreate
                  ? () => setQuickCatState({ open: true, defaultParentId: null })
                  : undefined
              }
            />
            <SearchableSelect
              className="w-40"
              options={subcategoryOptions}
              value={subcategoryId}
              onChange={(val) => {
                setSubcategoryId(val);
                setPage(1);
              }}
              clearable
              placeholder="All subcategories..."
            />
            <SearchableSelect
              className="w-36"
              options={brandOptions}
              value={brandId}
              onChange={(val) => {
                setBrandId(val);
                setPage(1);
              }}
              clearable
              placeholder="All brands..."
              quickAddLabel={canCreate ? "Quick Add Brand" : undefined}
              onQuickAdd={canCreate ? () => setQuickBrandOpen(true) : undefined}
            />
            <Select
              aria-label="Product status"
              value={isActiveFilter}
              onChange={(e) => {
                setIsActiveFilter(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
              className="w-32 h-9"
            >
              <option value="">All Status</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive</option>
            </Select>
            <Select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as "newest" | "oldest" | "name_asc" | "name_desc");
                setPage(1);
              }}
              className="w-44 h-9"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name_asc">Alphabetical (A → Z)</option>
              <option value="name_desc">Alphabetical (Z → A)</option>
            </Select>
            <Button
              variant={lowStockOnly ? "destructiveSoft" : "outline"}
              size="sm"
              onClick={() => {
                setLowStockOnly((v) => !v);
                setPage(1);
              }}
            >
              <AlertTriangle className="size-3.5" /> Low Stock Only
            </Button>
            {(search || categoryId || subcategoryId || brandId || isActiveFilter || lowStockOnly) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setCategoryId("");
                  setSubcategoryId("");
                  setBrandId("");
                  setIsActiveFilter("");
                  setLowStockOnly(false);
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </>
        }
        pagination={productsQuery.data?.meta}
        onPageChange={setPage}
      />

      <ProductFormModal
        key={editingProduct?.id ?? (formOpen ? "new-open" : "closed")}
        open={formOpen}
        editingProduct={editingProduct}
        categories={allCategories}
        brands={allBrands}
        loading={saveProductMutation.isPending}
        onClose={() => {
          setFormOpen(false);
          setEditingProduct(null);
        }}
        onQuickAddCategory={(parentId) =>
          setQuickCatState({ open: true, defaultParentId: parentId ?? null })
        }
        onQuickAddBrand={() => setQuickBrandOpen(true)}
        onSubmit={(payload) => saveProductMutation.mutate(payload)}
      />

      <QuickCategoryModal
        key={`${quickCatState.open ? "cat-open" : "cat-closed"}-${quickCatState.defaultParentId ?? "root"}`}
        open={quickCatState.open}
        parentCategories={allCategories}
        defaultParentId={quickCatState.defaultParentId}
        loading={quickCatMutation.isPending}
        onClose={() => setQuickCatState({ open: false, defaultParentId: null })}
        onSubmit={(payload) => quickCatMutation.mutate(payload)}
      />

      <QuickBrandModal
        key={quickBrandOpen ? "brand-open" : "brand-closed"}
        open={quickBrandOpen}
        loading={quickBrandMutation.isPending}
        onClose={() => setQuickBrandOpen(false)}
        onSubmit={(name) => quickBrandMutation.mutate(name)}
      />

      <ProductStockHistoryModal
        product={historyProduct}
        onClose={() => setHistoryProduct(null)}
      />

      <StockAdjustModal
        key={adjustState.open ? (adjustState.product?.id ?? "open") : "closed"}
        open={adjustState.open}
        onClose={() => setAdjustState({ open: false, product: null })}
        products={productsQuery.data?.data ?? []}
        defaultProduct={adjustState.product}
        canViewCost={canViewCost}
      />
    </div>
  );
}
