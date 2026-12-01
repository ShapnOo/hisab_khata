"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderTree, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import {
  BrandFormModal,
  CategoryFormModal,
  type SaveBrandPayload,
  type SaveCategoryPayload,
} from "@/features/products/CategoryModals";
import { useAuth } from "@/hooks/useAuth";
import { brandsService, categoriesService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { BrandRecord, CategoryRecord } from "@/types/api";

export default function CategoriesPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState<"categories" | "brands">("categories");
  const [catPage, setCatPage] = useState(1);
  const [catSearch, setCatSearch] = useState("");
  const [subPage, setSubPage] = useState(1);
  const [subSearch, setSubSearch] = useState("");
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);

  const [brandPage, setBrandPage] = useState(1);
  const [brandSearch, setBrandSearch] = useState("");

  const [formState, setFormState] = useState<{
    open: boolean;
    editing: CategoryRecord | null;
    defaultParentId: string | null;
  }>({ open: false, editing: null, defaultParentId: null });
  const [brandFormState, setBrandFormState] = useState<{
    open: boolean;
    editing: BrandRecord | null;
  }>({ open: false, editing: null });
  const [deleteTarget, setDeleteTarget] = useState<CategoryRecord | null>(null);
  const [deleteBrandTarget, setDeleteBrandTarget] = useState<BrandRecord | null>(null);

  const canCreate = hasPermission("products:create");
  const canUpdate = hasPermission("products:update");

  const allParentsQuery = useQuery({
    queryKey: ["categories", "all-parents"],
    queryFn: () => categoriesService.list({ limit: 100, onlyParents: true }),
  });

  const parentTableQuery = useQuery({
    queryKey: ["categories", "parents-table", { catPage, catSearch }],
    queryFn: () =>
      categoriesService.list({
        page: catPage,
        limit: 15,
        onlyParents: true,
        search: catSearch.trim() || undefined,
      }),
    enabled: activeTab === "categories",
  });

  const subTableQuery = useQuery({
    queryKey: ["categories", "subs-table", { subPage, subSearch, selectedParentId }],
    queryFn: () =>
      categoriesService.list({
        page: subPage,
        limit: 15,
        onlySubcategories: true,
        parentId: selectedParentId ?? undefined,
        search: subSearch.trim() || undefined,
      }),
    enabled: activeTab === "categories",
  });

  const brandsTableQuery = useQuery({
    queryKey: ["brands", "table", { brandPage, brandSearch }],
    queryFn: () =>
      brandsService.list({
        page: brandPage,
        limit: 15,
        search: brandSearch.trim() || undefined,
      }),
    enabled: activeTab === "brands",
  });

  const parentCategories = useMemo(
    () => allParentsQuery.data?.data ?? [],
    [allParentsQuery.data],
  );
  const selectedParent = parentCategories.find((p) => p.id === selectedParentId) ?? null;

  const saveMutation = useMutation({
    mutationFn: (payload: SaveCategoryPayload) =>
      formState.editing
        ? categoriesService.update(formState.editing.id, payload)
        : categoriesService.create(payload),
    onSuccess: () => {
      toast.success(formState.editing ? "Updated cleanly" : "Added cleanly");
      setFormState({ open: false, editing: null, defaultParentId: null });
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save category");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => categoriesService.delete(id),
    onSuccess: () => {
      toast.success("Deleted cleanly");
      if (deleteTarget?.id === selectedParentId) {
        setSelectedParentId(null);
      }
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to delete");
    },
  });

  const saveBrandMutation = useMutation({
    mutationFn: (payload: SaveBrandPayload) =>
      brandFormState.editing
        ? brandsService.update(brandFormState.editing.id, payload)
        : brandsService.create(payload),
    onSuccess: () => {
      toast.success(brandFormState.editing ? "Brand updated" : "Brand added");
      setBrandFormState({ open: false, editing: null });
      void queryClient.invalidateQueries({ queryKey: ["brands"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save brand");
    },
  });

  const deleteBrandMutation = useMutation({
    mutationFn: (id: string) => brandsService.delete(id),
    onSuccess: () => {
      toast.success("Brand deleted");
      setDeleteBrandTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["brands"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to delete brand");
    },
  });

  const requestDelete = (cat: CategoryRecord) => {
    if (!cat.parentId && (cat.subcategoryCount ?? 0) > 0) {
      toast.error(`Delete subcategories under "${cat.name}" first before deleting it.`);
      return;
    }
    setDeleteTarget(cat);
  };

  const parentColumns: DataTableColumn<CategoryRecord>[] = [
    {
      key: "name",
      header: "Category",
      render: (c) => (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-foreground">{c.name}</span>
            {!c.isActive && <Badge variant="neutral">Inactive</Badge>}
            {selectedParentId === c.id && <Badge variant="primary">Selected</Badge>}
          </div>
          {c.description && (
            <p className="text-[10px] text-muted-foreground line-clamp-1">{c.description}</p>
          )}
        </div>
      ),
    },
    {
      key: "counts",
      header: "Stats",
      render: (c) => (
        <div className="flex flex-wrap items-center gap-1">
          <Badge variant="info">{c.subcategoryCount ?? 0} sub</Badge>
          <Badge variant="neutral">{c.productCount ?? 0} prod</Badge>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (c) => (
        <div
          className="inline-flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {canCreate && (
            <Button
              variant="soft"
              size="xs"
              title={`Add subcategory under ${c.name}`}
              onClick={() =>
                setFormState({ open: true, editing: null, defaultParentId: c.id })
              }
            >
              <Plus className="size-3" /> Sub
            </Button>
          )}
          {canUpdate && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Edit ${c.name}`}
                onClick={() =>
                  setFormState({ open: true, editing: c, defaultParentId: null })
                }
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${c.name}`}
                onClick={() => requestDelete(c)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const subColumns: DataTableColumn<CategoryRecord>[] = [
    {
      key: "name",
      header: "Subcategory",
      render: (s) => (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-foreground">{s.name}</span>
            {!s.isActive && <Badge variant="neutral">Inactive</Badge>}
          </div>
          {s.description && (
            <p className="text-[10px] text-muted-foreground line-clamp-1">{s.description}</p>
          )}
        </div>
      ),
    },
    {
      key: "parent",
      header: "Main Category",
      render: (s) => <Badge variant="primary">{s.parentName || "—"}</Badge>,
    },
    {
      key: "prodCount",
      header: "Products",
      align: "center",
      render: (s) => <Badge variant="neutral">{s.productCount ?? 0}</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (s) => (
        <div className="inline-flex items-center justify-end gap-1">
          {canUpdate && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Edit ${s.name}`}
                onClick={() =>
                  setFormState({ open: true, editing: s, defaultParentId: s.parentId })
                }
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${s.name}`}
                onClick={() => requestDelete(s)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const brandColumns: DataTableColumn<BrandRecord>[] = [
    {
      key: "name",
      header: "Brand",
      render: (b) => (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-foreground">{b.name}</span>
            {!b.isActive && <Badge variant="neutral">Inactive</Badge>}
          </div>
          {b.description && (
            <p className="text-[10px] text-muted-foreground line-clamp-1">{b.description}</p>
          )}
        </div>
      ),
    },
    {
      key: "products",
      header: "Products",
      align: "center",
      render: (b) => <Badge variant="neutral">{b.productCount ?? 0}</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (b) => (
        <div className="inline-flex items-center justify-end gap-1">
          {canUpdate && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Edit ${b.name}`}
                onClick={() => setBrandFormState({ open: true, editing: b })}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${b.name}`}
                onClick={() => setDeleteBrandTarget(b)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={FolderTree}
        title="Categories, Subcategories & Brands"
        subtitle="Create, view, edit, and delete product categories, subcategories, and optional brands"
        actions={
          canCreate && activeTab === "categories" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setFormState({
                    open: true,
                    editing: null,
                    defaultParentId: selectedParentId ?? parentCategories[0]?.id ?? null,
                  })
                }
                disabled={parentCategories.length === 0}
              >
                <Plus className="size-4" />
                Add Subcategory
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  setFormState({ open: true, editing: null, defaultParentId: null })
                }
              >
                <Plus className="size-4" />
                Add Category
              </Button>
            </>
          ) : canCreate && activeTab === "brands" ? (
            <Button
              size="sm"
              onClick={() => setBrandFormState({ open: true, editing: null })}
            >
              <Plus className="size-4" />
              Add Brand
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <Button
          size="sm"
          variant={activeTab === "categories" ? "primary" : "outline"}
          onClick={() => setActiveTab("categories")}
        >
          <FolderTree className="size-4" />
          Categories &amp; Subcategories
        </Button>
        <Button
          size="sm"
          variant={activeTab === "brands" ? "primary" : "outline"}
          onClick={() => setActiveTab("brands")}
        >
          <Tag className="size-4" />
          Brands
        </Button>
      </div>

      {activeTab === "categories" ? (
        <div className="grid xl:grid-cols-2 gap-5 items-start">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Main Categories</CardTitle>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Click a category to filter its subcategories on the right
                </p>
              </div>
              {selectedParentId && (
                <Button variant="ghost" size="xs" onClick={() => setSelectedParentId(null)}>
                  Show All
                </Button>
              )}
            </CardHeader>
            <CardContent>
              <DataTable
                ariaLabel="Main categories table"
                columns={parentColumns}
                rows={parentTableQuery.data?.data ?? []}
                rowKey={(c) => c.id}
                isLoading={parentTableQuery.isLoading}
                searchValue={catSearch}
                onSearchChange={(val) => {
                  setCatSearch(val);
                  setCatPage(1);
                }}
                searchPlaceholder="Search main categories..."
                pagination={parentTableQuery.data?.meta}
                onPageChange={setCatPage}
                onRowClick={(c) => {
                  setSelectedParentId((prev) => (prev === c.id ? null : c.id));
                  setSubPage(1);
                }}
                emptyMessage="No categories created yet. Click Add Category to start."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>
                  {selectedParent ? `Subcategories: ${selectedParent.name}` : "All Subcategories"}
                </CardTitle>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Subcategories nested under main product categories
                </p>
              </div>
              {canCreate && selectedParent && (
                <Button
                  variant="soft"
                  size="xs"
                  onClick={() =>
                    setFormState({
                      open: true,
                      editing: null,
                      defaultParentId: selectedParent.id,
                    })
                  }
                >
                  <Plus className="size-3.5" /> Add Under {selectedParent.name}
                </Button>
              )}
            </CardHeader>
            <CardContent>
              <DataTable
                ariaLabel="Subcategories table"
                columns={subColumns}
                rows={subTableQuery.data?.data ?? []}
                rowKey={(s) => s.id}
                isLoading={subTableQuery.isLoading}
                searchValue={subSearch}
                onSearchChange={(val) => {
                  setSubSearch(val);
                  setSubPage(1);
                }}
                searchPlaceholder="Search subcategories..."
                pagination={subTableQuery.data?.meta}
                onPageChange={setSubPage}
                emptyMessage={
                  selectedParent
                    ? `No subcategories under "${selectedParent.name}" yet.`
                    : "No subcategories created yet."
                }
              />
            </CardContent>
          </Card>
        </div>
      ) : (
        <DataTable
          ariaLabel="Brands directory"
          columns={brandColumns}
          rows={brandsTableQuery.data?.data ?? []}
          rowKey={(b) => b.id}
          isLoading={brandsTableQuery.isLoading}
          searchValue={brandSearch}
          onSearchChange={(val) => {
            setBrandSearch(val);
            setBrandPage(1);
          }}
          searchPlaceholder="Search brands..."
          pagination={brandsTableQuery.data?.meta}
          onPageChange={setBrandPage}
          emptyMessage="No brands added yet. Click Add Brand to create one."
        />
      )}

      {formState.open && (
        <CategoryFormModal
          key={`${formState.editing?.id ?? "new"}-${formState.defaultParentId ?? "root"}`}
          open={formState.open}
          editingCategory={formState.editing}
          parentCategories={parentCategories}
          defaultParentId={formState.defaultParentId}
          loading={saveMutation.isPending}
          onClose={() => setFormState({ open: false, editing: null, defaultParentId: null })}
          onSubmit={(payload) => saveMutation.mutate(payload)}
        />
      )}

      {brandFormState.open && (
        <BrandFormModal
          key={brandFormState.editing?.id ?? "new-brand"}
          open={brandFormState.open}
          editingBrand={brandFormState.editing}
          loading={saveBrandMutation.isPending}
          onClose={() => setBrandFormState({ open: false, editing: null })}
          onSubmit={(payload) => saveBrandMutation.mutate(payload)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        destructive
        loading={deleteMutation.isPending}
        title={`Delete ${deleteTarget?.parentId ? "Subcategory" : "Category"} "${deleteTarget?.name ?? ""}"`}
        description={
          (deleteTarget?.productCount ?? 0) > 0
            ? `${deleteTarget?.productCount} product(s) currently reference "${deleteTarget?.name}". Deleting it will clear that category from those products (products remain safe). Continue?`
            : `Permanently delete "${deleteTarget?.name}"? This action is logged in audit logs.`
        }
        confirmLabel="Delete"
      />

      <ConfirmDialog
        open={Boolean(deleteBrandTarget)}
        onClose={() => setDeleteBrandTarget(null)}
        onConfirm={() => {
          if (deleteBrandTarget) deleteBrandMutation.mutate(deleteBrandTarget.id);
        }}
        destructive
        loading={deleteBrandMutation.isPending}
        title={`Delete Brand "${deleteBrandTarget?.name ?? ""}"`}
        description={
          (deleteBrandTarget?.productCount ?? 0) > 0
            ? `${deleteBrandTarget?.productCount} product(s) currently use "${deleteBrandTarget?.name}". Deleting it will clear the brand from those products. Continue?`
            : `Permanently delete brand "${deleteBrandTarget?.name}"?`
        }
        confirmLabel="Delete"
      />
    </div>
  );
}
