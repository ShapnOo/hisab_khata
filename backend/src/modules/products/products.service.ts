import crypto from "node:crypto";
import { and, asc, eq, ilike, isNull, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Request } from "express";
import { db } from "../../config/database.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../common/errors/AppError.js";
import { toMoneyString, toQtyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { categories, products } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import { toProductDto } from "./products.dto.js";
import type {
  CreateProductInput,
  ListProductsQuery,
  UpdateProductInput,
} from "./products.schema.js";

const subCategories = alias(categories, "sub_categories");

function generateAutoSku(): string {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `HK-${rand}`;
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

export async function listProducts(query: ListProductsQuery, canViewCost: boolean) {
  const conditions = [isNull(products.deletedAt)];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(products.name, pattern),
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
  if (query.lowStockOnly) {
    conditions.push(lte(products.currentStock, products.reorderLevel));
  }
  if (query.activeOnly) {
    conditions.push(eq(products.isActive, true));
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        subcategoryId: products.subcategoryId,
        subcategoryName: subCategories.name,
        sku: products.sku,
        barcode: products.barcode,
        name: products.name,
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
      .where(whereClause)
      .orderBy(asc(products.name))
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
      sku: products.sku,
      barcode: products.barcode,
      name: products.name,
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
  const sku = input.sku && input.sku.length > 0 ? input.sku.toUpperCase() : generateAutoSku();

  const existingSku = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.sku, sku))
    .limit(1);

  if (existingSku.length > 0) {
    throw new ConflictError("A product with this SKU already exists", "SKU_EXISTS");
  }

  const assignedCategories = await resolveCategoryAssignment(
    input.categoryId,
    input.subcategoryId,
  );

  const inserted = await db
    .insert(products)
    .values({
      categoryId: assignedCategories.categoryId,
      subcategoryId: assignedCategories.subcategoryId,
      sku,
      barcode: input.barcode ?? null,
      name: input.name,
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
      sku: created.sku,
      categoryId: created.categoryId,
      subcategoryId: created.subcategoryId,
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

  const nextSku = input.sku ? input.sku.toUpperCase() : undefined;
  if (nextSku && nextSku !== existing.sku) {
    const dup = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.sku, nextSku))
      .limit(1);
    if (dup.length > 0) {
      throw new ConflictError("A product with this SKU already exists", "SKU_EXISTS");
    }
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

  await db
    .update(products)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(nextSku !== undefined ? { sku: nextSku } : {}),
      ...(input.barcode !== undefined ? { barcode: input.barcode } : {}),
      ...(resolvedCatPatch
        ? {
            categoryId: resolvedCatPatch.categoryId,
            subcategoryId: resolvedCatPatch.subcategoryId,
          }
        : {}),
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
      suggestedSinglePrice: existing.suggestedSinglePrice,
      suggestedBulkPrice: existing.suggestedBulkPrice,
      isActive: existing.isActive,
    },
    afterState: input as unknown as Record<string, unknown>,
    req,
  });

  return getProductById(productId, canViewCost);
}
