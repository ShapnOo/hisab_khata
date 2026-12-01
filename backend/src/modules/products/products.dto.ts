export interface ProductRowWithCategory {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  unitLabel: string;
  suggestedSinglePrice: string;
  suggestedBulkPrice: string;
  minSinglePrice: string | null;
  minBulkPrice: string | null;
  weightedAvgCost: string;
  latestPurchaseCost: string;
  currentStock: string;
  reorderLevel: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toProductDto(row: ProductRowWithCategory, canViewCost: boolean) {
  const isLowStock = Number(row.currentStock) <= Number(row.reorderLevel);

  const base = {
    id: row.id,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    subcategoryId: row.subcategoryId,
    subcategoryName: row.subcategoryName,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    description: row.description,
    unitLabel: row.unitLabel,
    suggestedSinglePrice: row.suggestedSinglePrice,
    suggestedBulkPrice: row.suggestedBulkPrice,
    minSinglePrice: row.minSinglePrice,
    minBulkPrice: row.minBulkPrice,
    currentStock: row.currentStock,
    reorderLevel: row.reorderLevel,
    isLowStock,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };

  if (!canViewCost) {
    return base;
  }

  return {
    ...base,
    weightedAvgCost: row.weightedAvgCost,
    latestPurchaseCost: row.latestPurchaseCost,
  };
}
