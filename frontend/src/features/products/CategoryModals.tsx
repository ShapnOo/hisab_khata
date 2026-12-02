"use client";

import React, { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { NativeModal } from "@/components/shared/NativeModal";
import type { BrandRecord, CategoryRecord } from "@/types/api";

export interface SaveCategoryPayload {
  name: string;
  parentId: string | null;
  description?: string | null;
  isActive?: boolean;
}

export interface SaveBrandPayload {
  name: string;
  description?: string | null;
  isActive?: boolean;
}

export interface CategoryFormModalProps {
  open: boolean;
  editingCategory: CategoryRecord | null;
  parentCategories: CategoryRecord[];
  defaultParentId?: string | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: SaveCategoryPayload) => void;
}

export function CategoryFormModal({
  open,
  editingCategory,
  parentCategories,
  defaultParentId = null,
  loading,
  onClose,
  onSubmit,
}: CategoryFormModalProps) {
  const [name, setName] = useState(editingCategory?.name ?? "");
  const [parentId, setParentId] = useState<string>(
    editingCategory ? (editingCategory.parentId ?? "") : (defaultParentId ?? ""),
  );
  const [description, setDescription] = useState(editingCategory?.description ?? "");
  const [isActive, setIsActive] = useState(editingCategory?.isActive ?? true);

  const hasChildren = Boolean(editingCategory && (editingCategory.subcategoryCount ?? 0) > 0);
  const isSubcategory = Boolean(parentId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: SaveCategoryPayload = {
      name: name.trim(),
      parentId: parentId || null,
      description: description.trim() || null,
    };
    if (editingCategory) {
      payload.isActive = isActive;
    }
    onSubmit(payload);
  };

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title={
        editingCategory
          ? `Edit ${editingCategory.parentId ? "Subcategory" : "Category"}: ${editingCategory.name}`
          : isSubcategory
            ? "Add New Subcategory"
            : "Add New Category"
      }
      subtitle={
        editingCategory || defaultParentId
          ? "Update category details or parent assignment"
          : "Create a new product category"
      }
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        {(editingCategory || defaultParentId) && (
          <FieldWrapper
            label="Parent Category"
            htmlFor="cat-parent"
            hint={
              hasChildren
                ? "Cannot move under a parent while this category has subcategories."
                : undefined
            }
          >
            <Select
              id="cat-parent"
              disabled={hasChildren}
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
            >
              <option value="">Main Category (Top-Level)</option>
              {parentCategories
                .filter((p) => p.id !== editingCategory?.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    Subcategory of: {p.name}
                  </option>
                ))}
            </Select>
          </FieldWrapper>
        )}

        <FieldWrapper
          label={isSubcategory ? "Subcategory Name" : "Category Name"}
          htmlFor="cat-form-name"
          required
        >
          <Input
            id="cat-form-name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isSubcategory ? "e.g. Fast Chargers" : "e.g. Mobile Accessories"}
          />
        </FieldWrapper>

        <FieldWrapper label="Description (Optional)" htmlFor="cat-form-desc">
          <Textarea
            id="cat-form-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description or shelf notes"
            className="min-h-14"
          />
        </FieldWrapper>

        {editingCategory && (
          <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/20 px-3 py-2">
            <div>
              <span className="font-semibold text-foreground">Visibility</span>
              <p className="text-[10px] text-muted-foreground">
                Inactive categories stay hidden from new product forms
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={isActive ? "success" : "neutral"}>
                {isActive ? "Active" : "Inactive"}
              </Badge>
              <Select
                aria-label="Category active state"
                value={isActive ? "true" : "false"}
                onChange={(e) => setIsActive(e.target.value === "true")}
                className="w-28 h-8"
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
            </div>
          </div>
        )}

        <div className="pt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            {editingCategory ? "Save Changes" : isSubcategory ? "Add Subcategory" : "Add Category"}
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}

export function BrandFormModal({
  open,
  editingBrand,
  loading,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editingBrand: BrandRecord | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: SaveBrandPayload) => void;
}) {
  const [name, setName] = useState(editingBrand?.name ?? "");
  const [description, setDescription] = useState(editingBrand?.description ?? "");
  const [isActive, setIsActive] = useState(editingBrand?.isActive ?? true);

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title={editingBrand ? `Edit Brand: ${editingBrand.name}` : "Add New Brand"}
      subtitle="Optional manufacturer or brand tag shown on products"
      maxWidthClass="max-w-md"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            name: name.trim(),
            description: description.trim() || null,
            ...(editingBrand ? { isActive } : {}),
          });
        }}
        className="space-y-3.5 text-xs"
      >
        <FieldWrapper label="Brand Name" htmlFor="brand-form-name" required>
          <Input
            id="brand-form-name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Samsung, Anker, Xiaomi"
          />
        </FieldWrapper>

        <FieldWrapper label="Notes (Optional)" htmlFor="brand-form-desc">
          <Textarea
            id="brand-form-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Distributor notes or warranty term"
            className="min-h-14"
          />
        </FieldWrapper>

        {editingBrand && (
          <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/20 px-3 py-2">
            <span className="font-semibold text-foreground">Status</span>
            <Select
              aria-label="Brand active status"
              value={isActive ? "true" : "false"}
              onChange={(e) => setIsActive(e.target.value === "true")}
              className="w-28 h-8"
            >
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </Select>
          </div>
        )}

        <div className="pt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            {editingBrand ? "Save Brand" : "Add Brand"}
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}
