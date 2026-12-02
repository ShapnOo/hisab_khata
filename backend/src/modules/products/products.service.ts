import crypto from "node:crypto";
import { and, asc, desc, eq, ilike, isNull, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { BadRequestError, NotFoundError } from "../../common/errors/AppError.js";
import { toMoneyString, toQtyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { brands, categories, products } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import { toProductDto } from "./products.dto.js";
import type {
  CreateProductInput,
  ListProductsQuery,
  UpdateProductInput,
} from "./products.schema.js";

const subCategories = alias(categories, "sub_categories");

async function generateUniqueSku(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const candidate = `HK-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const exists = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.sku, candidate))
      .limit(1);
    if (exists.length === 0) return candidate;
  }
  return `HK-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

async function generateUniqueBarcode(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const candidate = String(crypto.randomInt(1_000_000, 9_999_999));
    const exists = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.barcode, candidate))
      .limit(1);
    if (exists.length === 0) return candidate;
  }
  return String(crypto.randomInt(10_000_000, 99_999_999));
}

async function resolveCategoryAssignment(
  rawCategoryId: string | null | undefined,
  rawSubcategoryId: string | null | undefined,
): Promise<{ categoryId: string | null; subcategoryId: string | null }> {
  const categoryId = rawCategoryId ?? null;
  const subcategoryId = rawSubcategoryId ?? null;

  if (subcategoryId) {
    const subRows = await db
      .select({ id: categories.id, parentId: categories.parentId })
      .from(categories)
      .where(eq(categories.id, subcategoryId))
      .limit(1);

    const sub = subRows[0];
    if (!sub) {
      throw new NotFoundError("Subcategory not found", "SUBCATEGORY_NOT_FOUND");
    }
    if (!sub.parentId) {
      throw new BadRequestError(
        "Selected subcategory is a top-level category",
        "INVALID_SUBCATEGORY",
      );
    }
    if (categoryId && categoryId !== sub.parentId) {
      throw new BadRequestError(
        "Selected subcategory does not belong to the chosen category",
        "SUBCATEGORY_MISMATCH",
      );
    }
    return { categoryId: sub.parentId, subcategoryId: sub.id };
  }

  if (categoryId) {
    const catRows = await db
      .select({ id: categories.id, parentId: categories.parentId })
      .from(categories)
      .where(eq(categories.id, categoryId))
      .limit(1);

    const cat = catRows[0];
    if (!cat) {
      throw new NotFoundError("Category not found", "CATEGORY_NOT_FOUND");
    }
    if (cat.parentId) {
      return { categoryId: cat.parentId, subcategoryId: cat.id };
    }
    return { categoryId: cat.id, subcategoryId: null };
  }

  return { categoryId: null, subcategoryId: null };
}

async function assertBrandExists(brandId: string | null | undefined) {
  if (!brandId) return;
  const found = await db
    .select({ id: brands.id })
    .from(brands)
    .where(eq(brands.id, brandId))
    .limit(1);
  if (found.length === 0) {
    throw new NotFoundError("Brand not found", "BRAND_NOT_FOUND");
  }
}

export async function listProducts(query: ListProductsQuery, canViewCost: boolean) {
  const conditions = [isNull(products.deletedAt)];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(products.name, pattern),
        ilike(products.nameBn, pattern),
        ilike(products.sku, pattern),
        ilike(products.barcode, pattern),
      )!,
    );
  }
  if (query.categoryId) {
    conditions.push(eq(products.categoryId, query.categoryId));
  }
  if (query.subcategoryId) {
    conditions.push(eq(products.subcategoryId, query.subcategoryId));
  }
  if (query.brandId) {
    conditions.push(eq(products.brandId, query.brandId));
  }
  if (query.lowStockOnly) {
    conditions.push(lte(products.currentStock, products.reorderLevel));
  }
  if (query.activeOnly) {
    conditions.push(eq(products.isActive, true));
  }
  if (query.isActive !== undefined) {
    conditions.push(eq(products.isActive, query.isActive));
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.limit;

  const orderClause =
    query.sortBy === "oldest"
      ? asc(products.createdAt)
      : query.sortBy === "name_asc"
        ? asc(products.name)
        : query.sortBy === "name_desc"
          ? desc(products.name)
          : desc(products.createdAt);

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        subcategoryId: products.subcategoryId,
        subcategoryName: subCategories.name,
        brandId: products.brandId,
        brandName: brands.name,
        sku: products.sku,
        barcode: products.barcode,
        name: products.name,
        nameBn: products.nameBn,
        description: products.description,
        unitLabel: products.unitLabel,
        suggestedSinglePrice: products.suggestedSinglePrice,
        suggestedBulkPrice: products.suggestedBulkPrice,
        minSinglePrice: products.minSinglePrice,
        minBulkPrice: products.minBulkPrice,
        weightedAvgCost: products.weightedAvgCost,
        latestPurchaseCost: products.latestPurchaseCost,
        currentStock: products.currentStock,
        reorderLevel: products.reorderLevel,
        isActive: products.isActive,
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(subCategories, eq(products.subcategoryId, subCategories.id))
      .leftJoin(brands, eq(products.brandId, brands.id))
      .where(whereClause)
      .orderBy(orderClause, desc(products.createdAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .where(whereClause),
  ]);

  return {
    items: rows.map((row) => toProductDto(row, canViewCost)),
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function getProductById(productId: string, canViewCost: boolean) {
  const rows = await db
    .select({
      id: products.id,
      categoryId: products.categoryId,
      categoryName: categories.name,
      subcategoryId: products.subcategoryId,
      subcategoryName: subCategories.name,
      brandId: products.brandId,
      brandName: brands.name,
      sku: products.sku,
      barcode: products.barcode,
      name: products.name,
      nameBn: products.nameBn,
      description: products.description,
      unitLabel: products.unitLabel,
      suggestedSinglePrice: products.suggestedSinglePrice,
      suggestedBulkPrice: products.suggestedBulkPrice,
      minSinglePrice: products.minSinglePrice,
      minBulkPrice: products.minBulkPrice,
      weightedAvgCost: products.weightedAvgCost,
      latestPurchaseCost: products.latestPurchaseCost,
      currentStock: products.currentStock,
      reorderLevel: products.reorderLevel,
      isActive: products.isActive,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(subCategories, eq(products.subcategoryId, subCategories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .where(and(eq(products.id, productId), isNull(products.deletedAt)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new NotFoundError("Product not found", "PRODUCT_NOT_FOUND");
  }

  return toProductDto(row, canViewCost);
}

export async function createProduct(
  input: CreateProductInput,
  canViewCost: boolean,
  req: Request,
) {
  const [sku, barcode, assignedCategories] = await Promise.all([
    generateUniqueSku(),
    generateUniqueBarcode(),
    resolveCategoryAssignment(input.categoryId, input.subcategoryId),
  ]);
  await assertBrandExists(input.brandId);

  const inserted = await db
    .insert(products)
    .values({
      categoryId: assignedCategories.categoryId,
      subcategoryId: assignedCategories.subcategoryId,
      brandId: input.brandId ?? null,
      sku,
      barcode,
      name: input.name,
      nameBn: input.nameBn ?? null,
      description: input.description ?? null,
      unitLabel: input.unitLabel,
      suggestedSinglePrice: toMoneyString(input.suggestedSinglePrice),
      suggestedBulkPrice: toMoneyString(input.suggestedBulkPrice),
      minSinglePrice:
        input.minSinglePrice !== undefined && input.minSinglePrice !== null
          ? toMoneyString(input.minSinglePrice)
          : null,
      minBulkPrice:
        input.minBulkPrice !== undefined && input.minBulkPrice !== null
          ? toMoneyString(input.minBulkPrice)
          : null,
      reorderLevel: toQtyString(input.reorderLevel),
      createdBy: req.auth?.userId ?? null,
    })
    .returning();

  const created = inserted[0]!;

  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "PRODUCT_CREATED",
    entityType: "product",
    entityId: created.id,
    afterState: {
      name: created.name,
      nameBn: created.nameBn,
      sku: created.sku,
      barcode: created.barcode,
      categoryId: created.categoryId,
      subcategoryId: created.subcategoryId,
      brandId: created.brandId,
      suggestedSinglePrice: created.suggestedSinglePrice,
      suggestedBulkPrice: created.suggestedBulkPrice,
    },
    req,
  });

  return getProductById(created.id, canViewCost);
}

export async function updateProduct(
  productId: string,
  input: UpdateProductInput,
  canViewCost: boolean,
  req: Request,
) {
  const existingRows = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), isNull(products.deletedAt)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError("Product not found", "PRODUCT_NOT_FOUND");
  }

  let resolvedCatPatch: { categoryId: string | null; subcategoryId: string | null } | null = null;
  if (input.categoryId !== undefined || input.subcategoryId !== undefined) {
    const rawCat = input.categoryId !== undefined ? input.categoryId : existing.categoryId;
    const rawSub =
      input.subcategoryId !== undefined
        ? input.subcategoryId
        : input.categoryId !== undefined && input.categoryId !== existing.categoryId
          ? null
          : existing.subcategoryId;
    resolvedCatPatch = await resolveCategoryAssignment(rawCat, rawSub);
  }

  if (input.brandId !== undefined) {
    await assertBrandExists(input.brandId);
  }

  await db
    .update(products)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.nameBn !== undefined ? { nameBn: input.nameBn } : {}),
      ...(resolvedCatPatch
        ? {
            categoryId: resolvedCatPatch.categoryId,
            subcategoryId: resolvedCatPatch.subcategoryId,
          }
        : {}),
      ...(input.brandId !== undefined ? { brandId: input.brandId } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.unitLabel !== undefined ? { unitLabel: input.unitLabel } : {}),
      ...(input.suggestedSinglePrice !== undefined
        ? { suggestedSinglePrice: toMoneyString(input.suggestedSinglePrice) }
        : {}),
      ...(input.suggestedBulkPrice !== undefined
        ? { suggestedBulkPrice: toMoneyString(input.suggestedBulkPrice) }
        : {}),
      ...(input.minSinglePrice !== undefined
        ? {
            minSinglePrice:
              input.minSinglePrice === null ? null : toMoneyString(input.minSinglePrice),
          }
        : {}),
      ...(input.minBulkPrice !== undefined
        ? { minBulkPrice: input.minBulkPrice === null ? null : toMoneyString(input.minBulkPrice) }
        : {}),
      ...(input.reorderLevel !== undefined ? { reorderLevel: toQtyString(input.reorderLevel) } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(products.id, productId));

  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "PRODUCT_UPDATED",
    entityType: "product",
    entityId: productId,
    beforeState: {
      name: existing.name,
      nameBn: existing.nameBn,
      brandId: existing.brandId,
      suggestedSinglePrice: existing.suggestedSinglePrice,
      suggestedBulkPrice: existing.suggestedBulkPrice,
      isActive: existing.isActive,
    },
    afterState: input as unknown as Record<string, unknown>,
    req,
  });

  return getProductById(productId, canViewCost);
}
