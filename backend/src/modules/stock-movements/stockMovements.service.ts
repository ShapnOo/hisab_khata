import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "../../config/database.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { products, stockMovements, users } from "../../db/schema/index.js";
import type { ListStockMovementsQuery } from "./stockMovements.schema.js";

export async function listStockMovements(
  query: ListStockMovementsQuery,
  canViewCost: boolean,
) {
  const conditions = [];
  if (query.productId) {
    conditions.push(eq(stockMovements.productId, query.productId));
  }
  if (query.movementType) {
    conditions.push(eq(stockMovements.movementType, query.movementType));
  }
  if (query.from) {
    conditions.push(gte(stockMovements.createdAt, new Date(`${query.from}T00:00:00.000+06:00`)));
  }
  if (query.to) {
    conditions.push(lte(stockMovements.createdAt, new Date(`${query.to}T23:59:59.999+06:00`)));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: stockMovements.id,
        productId: stockMovements.productId,
        productName: products.name,
        productSku: products.sku,
        unitLabel: products.unitLabel,
        movementType: stockMovements.movementType,
        qtyDelta: stockMovements.qtyDelta,
        balanceAfter: stockMovements.balanceAfter,
        unitCost: stockMovements.unitCost,
        referenceType: stockMovements.referenceType,
        referenceId: stockMovements.referenceId,
        notes: stockMovements.notes,
        actorName: users.name,
        createdAt: stockMovements.createdAt,
      })
      .from(stockMovements)
      .innerJoin(products, eq(stockMovements.productId, products.id))
      .leftJoin(users, eq(stockMovements.createdBy, users.id))
      .where(whereClause)
      .orderBy(desc(stockMovements.createdAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(stockMovements)
      .where(whereClause),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      productId: row.productId,
      productName: row.productName,
      productSku: row.productSku,
      unitLabel: row.unitLabel,
      movementType: row.movementType,
      qtyDelta: row.qtyDelta,
      balanceAfter: row.balanceAfter,
      ...(canViewCost ? { unitCost: row.unitCost } : {}),
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      notes: row.notes,
      actorName: row.actorName,
      createdAt: row.createdAt,
    })),
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}
