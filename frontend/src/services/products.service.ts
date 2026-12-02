import type {
  BrandRecord,
  CategoryRecord,
  ProductRecord,
  StockMovementRecord,
} from "@/types/api";
import { apiRequest } from "./apiClient";

export const brandsService = {
  async list(params: { page?: number; limit?: number; search?: string; activeOnly?: boolean } = {}) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.search) sp.set("search", params.search);
    if (params.activeOnly) sp.set("activeOnly", "true");
    const qs = sp.toString();
    return apiRequest<BrandRecord[]>(`/api/v1/brands${qs ? `?${qs}` : ""}`);
  },

  async create(payload: { name: string; description?: string | null }) {
    const res = await apiRequest<BrandRecord>("/api/v1/brands", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async update(
    brandId: string,
    payload: { name?: string; description?: string | null; isActive?: boolean },
  ) {
    const res = await apiRequest<BrandRecord>(`/api/v1/brands/${brandId}`, {
      method: "PATCH",
      body: payload,
    });
    return res.data;
  },

  async delete(brandId: string) {
    const res = await apiRequest<{ deleted: boolean; id: string }>(`/api/v1/brands/${brandId}`, {
      method: "DELETE",
    });
    return res.data;
  },
};

export const categoriesService = {
  async list(
    params: {
      page?: number;
      limit?: number;
      search?: string;
      parentId?: string;
      onlyParents?: boolean;
      onlySubcategories?: boolean;
      activeOnly?: boolean;
      sortBy?: "newest" | "oldest" | "name_asc" | "name_desc";
    } = {},
  ) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.search) sp.set("search", params.search);
    if (params.parentId) sp.set("parentId", params.parentId);
    if (params.onlyParents) sp.set("onlyParents", "true");
    if (params.onlySubcategories) sp.set("onlySubcategories", "true");
    if (params.activeOnly) sp.set("activeOnly", "true");
    if (params.sortBy) sp.set("sortBy", params.sortBy);
    const qs = sp.toString();
    return apiRequest<CategoryRecord[]>(`/api/v1/categories${qs ? `?${qs}` : ""}`);
  },

  async create(payload: {
    name: string;
    parentId?: string | null;
    description?: string | null;
  }) {
    const res = await apiRequest<CategoryRecord>("/api/v1/categories", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async update(
    categoryId: string,
    payload: {
      name?: string;
      parentId?: string | null;
      description?: string | null;
      isActive?: boolean;
    },
  ) {
    const res = await apiRequest<CategoryRecord>(`/api/v1/categories/${categoryId}`, {
      method: "PATCH",
      body: payload,
    });
    return res.data;
  },

  async delete(categoryId: string) {
    const res = await apiRequest<{ deleted: boolean; id: string }>(
      `/api/v1/categories/${categoryId}`,
      { method: "DELETE" },
    );
    return res.data;
  },
};

export interface SaveProductPayload {
  name: string;
  nameBn?: string | null;
  categoryId?: string | null;
  subcategoryId?: string | null;
  brandId?: string | null;
  description?: string | null;
  unitLabel?: string;
  suggestedSinglePrice: number;
  suggestedBulkPrice: number;
  minSinglePrice?: number | null;
  minBulkPrice?: number | null;
  reorderLevel?: number;
  isActive?: boolean;
}

export const productsService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    subcategoryId?: string;
    brandId?: string;
    lowStockOnly?: boolean;
    activeOnly?: boolean;
    isActive?: "true" | "false";
    sortBy?: "newest" | "oldest" | "name_asc" | "name_desc";
  }) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.search) sp.set("search", params.search);
    if (params.categoryId) sp.set("categoryId", params.categoryId);
    if (params.subcategoryId) sp.set("subcategoryId", params.subcategoryId);
    if (params.brandId) sp.set("brandId", params.brandId);
    if (params.lowStockOnly) sp.set("lowStockOnly", "true");
    if (params.activeOnly) sp.set("activeOnly", "true");
    if (params.isActive) sp.set("isActive", params.isActive);
    if (params.sortBy) sp.set("sortBy", params.sortBy);
    const qs = sp.toString();
    return apiRequest<ProductRecord[]>(`/api/v1/products${qs ? `?${qs}` : ""}`);
  },

  async create(payload: Omit<SaveProductPayload, "isActive">) {
    const res = await apiRequest<ProductRecord>("/api/v1/products", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async update(productId: string, payload: Partial<SaveProductPayload>) {
    const res = await apiRequest<ProductRecord>(`/api/v1/products/${productId}`, {
      method: "PATCH",
      body: payload,
    });
    return res.data;
  },
};

export const stockMovementsService = {
  async list(params: {
    page?: number;
    limit?: number;
    productId?: string;
    movementType?: string;
    from?: string;
    to?: string;
  }) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.productId) sp.set("productId", params.productId);
    if (params.movementType) sp.set("movementType", params.movementType);
    if (params.from) sp.set("from", params.from);
    if (params.to) sp.set("to", params.to);
    const qs = sp.toString();
    return apiRequest<StockMovementRecord[]>(`/api/v1/stock-movements${qs ? `?${qs}` : ""}`);
  },

  async adjust(payload: {
    productId: string;
    adjustmentKind: "OPENING_STOCK" | "STOCK_IN" | "DAMAGE_OUT" | "CORRECTION";
    qtyDelta: number;
    unitCost?: number;
    notes: string;
  }) {
    const res = await apiRequest<{ product: ProductRecord; movement: StockMovementRecord }>(
      "/api/v1/stock-movements/adjust",
      {
        method: "POST",
        body: payload,
      },
    );
    return res.data;
  },
};
