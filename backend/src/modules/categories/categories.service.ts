import { and, asc, desc, eq, ilike, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Request } from "express";
import { db } from "../../config/database.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../common/errors/AppError.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { categories } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from "./categories.schema.js";

const parentCategory = alias(categories, "parent_category");

async function assertUniqueNameInScope(
  name: string,
  parentId: string | null,
  excludeCategoryId?: string,
) {
  const conditions = [
    sql`lower(${categories.name}) = ${name.toLowerCase()}`,
    parentId ? eq(categories.parentId, parentId) : isNull(categories.parentId),
  ];

  if (excludeCategoryId) {
    conditions.push(ne(categories.id, excludeCategoryId));
  }

  const dup = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(...conditions))
    .limit(1);

  if (dup.length > 0) {
    throw new ConflictError(
      parentId
        ? "A subcategory with this name already exists under this category"
        : "A category with this name already exists",
      "CATEGORY_EXISTS",
    );
  }
}

async function assertValidParentCategory(parentId: string) {
  const parentRows = await db
    .select({ id: categories.id, parentId: categories.parentId })
    .from(categories)
    .where(eq(categories.id, parentId))
    .limit(1);

  const parent = parentRows[0];
  if (!parent) {
    throw new NotFoundError("Parent category not found", "PARENT_CATEGORY_NOT_FOUND");
  }
  if (parent.parentId !== null) {
    throw new BadRequestError(
      "Subcategories can only belong to a top-level category",
      "NESTED_SUBCATEGORY_NOT_ALLOWED",
    );
  }
}

export async function listCategories(query: ListCategoriesQuery) {
  const conditions = [];
  if (query.search) {
    conditions.push(ilike(categories.name, `%${query.search}%`));
  }
  if (query.parentId) {
    conditions.push(eq(categories.parentId, query.parentId));
  }
  if (query.onlyParents) {
    conditions.push(isNull(categories.parentId));
  }
  if (query.onlySubcategories) {
    conditions.push(isNotNull(categories.parentId));
  }
  if (query.activeOnly) {
    conditions.push(eq(categories.isActive, true));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const orderClause =
    query.sortBy === "oldest"
      ? asc(categories.createdAt)
      : query.sortBy === "name_asc"
        ? asc(categories.name)
        : query.sortBy === "name_desc"
          ? desc(categories.name)
          : desc(categories.createdAt);

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: categories.id,
        parentId: categories.parentId,
        parentName: parentCategory.name,
        name: categories.name,
        description: categories.description,
        isActive: categories.isActive,
        subcategoryCount: sql<number>`(SELECT count(*)::int FROM categories c2 WHERE c2.parent_id = ${categories.id})`,
        productCount: sql<number>`(SELECT count(*)::int FROM products pr WHERE pr.deleted_at IS NULL AND (pr.category_id = ${categories.id} OR pr.subcategory_id = ${categories.id}))`,
        createdAt: categories.createdAt,
        updatedAt: categories.updatedAt,
      })
      .from(categories)
      .leftJoin(parentCategory, eq(categories.parentId, parentCategory.id))
      .where(whereClause)
      .orderBy(orderClause, desc(categories.createdAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(categories)
      .where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function createCategory(input: CreateCategoryInput, req: Request) {
  const parentId = input.parentId ?? null;
  if (parentId) {
    await assertValidParentCategory(parentId);
  }

  await assertUniqueNameInScope(input.name, parentId);

  const rows = await db
    .insert(categories)
    .values({
      parentId,
      name: input.name,
      description: input.description ?? null,
    })
    .returning();

  const created = rows[0]!;
  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: parentId ? "SUBCATEGORY_CREATED" : "CATEGORY_CREATED",
    entityType: "category",
    entityId: created.id,
    afterState: { name: created.name, parentId },
    req,
  });

  const enriched = await db
    .select({
      id: categories.id,
      parentId: categories.parentId,
      parentName: parentCategory.name,
      name: categories.name,
      description: categories.description,
      isActive: categories.isActive,
      subcategoryCount: sql<number>`0::int`,
      productCount: sql<number>`0::int`,
      createdAt: categories.createdAt,
      updatedAt: categories.updatedAt,
    })
    .from(categories)
    .leftJoin(parentCategory, eq(categories.parentId, parentCategory.id))
    .where(eq(categories.id, created.id))
    .limit(1);

  return enriched[0]!;
}

export async function updateCategory(
  categoryId: string,
  input: UpdateCategoryInput,
  req: Request,
) {
  const existingRows = await db
    .select()
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  const existing = existingRows[0];

  if (!existing) {
    throw new NotFoundError("Category not found", "CATEGORY_NOT_FOUND");
  }

  const nextParentId =
    input.parentId !== undefined ? input.parentId : existing.parentId;
  const nextName = input.name ?? existing.name;

  if (nextParentId === categoryId) {
    throw new BadRequestError("A category cannot be its own parent", "INVALID_PARENT_CATEGORY");
  }

  if (nextParentId) {
    await assertValidParentCategory(nextParentId);
    // Cannot convert a parent category that still has subcategories into a subcategory
    const childCheck = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.parentId, categoryId))
      .limit(1);
    if (childCheck.length > 0) {
      throw new ConflictError(
        "Category already contains subcategories and cannot become a subcategory",
        "CATEGORY_HAS_SUBCATEGORIES",
      );
    }
  }

  if (
    nextName.toLowerCase() !== existing.name.toLowerCase() ||
    nextParentId !== existing.parentId
  ) {
    await assertUniqueNameInScope(nextName, nextParentId ?? null, categoryId);
  }

  await db
    .update(categories)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(categories.id, categoryId));

  const enriched = await db
    .select({
      id: categories.id,
      parentId: categories.parentId,
      parentName: parentCategory.name,
      name: categories.name,
      description: categories.description,
      isActive: categories.isActive,
      subcategoryCount: sql<number>`(SELECT count(*)::int FROM categories c2 WHERE c2.parent_id = ${categories.id})`,
      productCount: sql<number>`(SELECT count(*)::int FROM products pr WHERE pr.deleted_at IS NULL AND (pr.category_id = ${categories.id} OR pr.subcategory_id = ${categories.id}))`,
      createdAt: categories.createdAt,
      updatedAt: categories.updatedAt,
    })
    .from(categories)
    .leftJoin(parentCategory, eq(categories.parentId, parentCategory.id))
    .where(eq(categories.id, categoryId))
    .limit(1);

  const updated = enriched[0]!;
  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "CATEGORY_UPDATED",
    entityType: "category",
    entityId: categoryId,
    beforeState: {
      name: existing.name,
      parentId: existing.parentId,
      isActive: existing.isActive,
    },
    afterState: {
      name: updated.name,
      parentId: updated.parentId,
      isActive: updated.isActive,
    },
    req,
  });

  return updated;
}

export async function deleteCategory(categoryId: string, req: Request) {
  const existingRows = await db
    .select()
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  const existing = existingRows[0];

  if (!existing) {
    throw new NotFoundError("Category not found", "CATEGORY_NOT_FOUND");
  }

  const children = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.parentId, categoryId))
    .limit(1);

  if (children.length > 0) {
    throw new ConflictError(
      "Delete all subcategories under this category first before deleting the category",
      "CATEGORY_HAS_SUBCATEGORIES",
    );
  }

  await db.delete(categories).where(eq(categories.id, categoryId));

  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: existing.parentId ? "SUBCATEGORY_DELETED" : "CATEGORY_DELETED",
    entityType: "category",
    entityId: categoryId,
    severity: "WARN",
    beforeState: { name: existing.name, parentId: existing.parentId },
    req,
  });

  return { deleted: true, id: categoryId };
}
