import { and, asc, eq, ilike, ne, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { ConflictError, NotFoundError } from "../../common/errors/AppError.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { brands } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type { CreateBrandInput, ListBrandsQuery, UpdateBrandInput } from "./brands.schema.js";

export async function listBrands(query: ListBrandsQuery) {
  const conditions = [];
  if (query.search) {
    conditions.push(ilike(brands.name, `%${query.search}%`));
  }
  if (query.activeOnly) {
    conditions.push(eq(brands.isActive, true));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: brands.id,
        name: brands.name,
        description: brands.description,
        isActive: brands.isActive,
        productCount: sql<number>`(SELECT count(*)::int FROM products pr WHERE pr.deleted_at IS NULL AND pr.brand_id = ${brands.id})`,
        createdAt: brands.createdAt,
        updatedAt: brands.updatedAt,
      })
      .from(brands)
      .where(whereClause)
      .orderBy(asc(brands.name))
      .limit(query.limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(brands).where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function createBrand(input: CreateBrandInput, req: Request) {
  const dup = await db
    .select({ id: brands.id })
    .from(brands)
    .where(sql`lower(${brands.name}) = ${input.name.toLowerCase()}`)
    .limit(1);

  if (dup.length > 0) {
    throw new ConflictError("A brand with this name already exists", "BRAND_EXISTS");
  }

  const inserted = await db
    .insert(brands)
    .values({
      name: input.name,
      description: input.description ?? null,
    })
    .returning();

  const created = inserted[0]!;
  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "BRAND_CREATED",
    entityType: "brand",
    entityId: created.id,
    afterState: { name: created.name },
    req,
  });

  return { ...created, productCount: 0 };
}

export async function updateBrand(brandId: string, input: UpdateBrandInput, req: Request) {
  const existingRows = await db.select().from(brands).where(eq(brands.id, brandId)).limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError("Brand not found", "BRAND_NOT_FOUND");
  }

  if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
    const dup = await db
      .select({ id: brands.id })
      .from(brands)
      .where(and(sql`lower(${brands.name}) = ${input.name.toLowerCase()}`, ne(brands.id, brandId)))
      .limit(1);
    if (dup.length > 0) {
      throw new ConflictError("A brand with this name already exists", "BRAND_EXISTS");
    }
  }

  const updatedRows = await db
    .update(brands)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(brands.id, brandId))
    .returning();

  const updated = updatedRows[0]!;
  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "BRAND_UPDATED",
    entityType: "brand",
    entityId: brandId,
    beforeState: { name: existing.name, isActive: existing.isActive },
    afterState: { name: updated.name, isActive: updated.isActive },
    req,
  });

  return updated;
}

export async function deleteBrand(brandId: string, req: Request) {
  const existingRows = await db.select().from(brands).where(eq(brands.id, brandId)).limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError("Brand not found", "BRAND_NOT_FOUND");
  }

  await db.delete(brands).where(eq(brands.id, brandId));

  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "BRAND_DELETED",
    entityType: "brand",
    entityId: brandId,
    severity: "WARN",
    beforeState: { name: existing.name },
    req,
  });

  return { deleted: true, id: brandId };
}
