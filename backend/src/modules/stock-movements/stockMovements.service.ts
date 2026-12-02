import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { BadRequestError, NotFoundError } from "../../common/errors/AppError.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { products, stockMovements, users } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type { AdjustStockInput, ListStockMovementsQuery } from "./stockMovements.schema.js";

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

export async function adjustStock(
  input: AdjustStockInput,
  actorUserId: string,
  req: Request,
) {
  const deltaDec = dec(input.qtyDelta);

  const txResult = await db.transaction(async (tx) => {
    const productRows = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, input.productId), isNull(products.deletedAt)))
      .for("update")
      .limit(1);

    const product = productRows[0];
    if (!product) {
      throw new NotFoundError("Product not found", "PRODUCT_NOT_FOUND");
    }

    const oldStockDec = dec(product.currentStock);
    const newStockDec = oldStockDec.plus(deltaDec);

    if (newStockDec.lessThan(0)) {
      throw new BadRequestError(
        `Insufficient stock: current stock is ${product.currentStock} ${product.unitLabel}`,
        "INSUFFICIENT_STOCK",
      );
    }

    if (
      (input.adjustmentKind === "OPENING_STOCK" || input.adjustmentKind === "STOCK_IN") &&
      deltaDec.lessThanOrEqualTo(0)
    ) {
      throw new BadRequestError(
        "Opening stock or stock-in quantity must be positive",
        "INVALID_ADJUSTMENT_QTY",
      );
    }

    if (input.adjustmentKind === "DAMAGE_OUT" && deltaDec.greaterThanOrEqualTo(0)) {
      throw new BadRequestError(
        "Damage / wastage quantity delta must be negative",
        "INVALID_ADJUSTMENT_QTY",
      );
    }

    let nextAvgCost = product.weightedAvgCost;
    const movementUnitCost =
      input.unitCost !== undefined ? toMoneyString(dec(input.unitCost)) : product.weightedAvgCost;

    if (deltaDec.greaterThan(0) && input.unitCost !== undefined && newStockDec.greaterThan(0)) {
      if (oldStockDec.lessThanOrEqualTo(0)) {
        nextAvgCost = toMoneyString(dec(input.unitCost));
      } else {
        const totalCost = oldStockDec
          .mul(dec(product.weightedAvgCost))
          .plus(deltaDec.mul(dec(input.unitCost)));
        nextAvgCost = toMoneyString(totalCost.div(newStockDec));
      }
    }

    const [updatedProduct] = await tx
      .update(products)
      .set({
        currentStock: newStockDec.toFixed(3),
        weightedAvgCost: nextAvgCost,
        updatedAt: new Date(),
      })
      .where(eq(products.id, product.id))
      .returning();

    const referenceType =
      input.adjustmentKind === "OPENING_STOCK" ? "OPENING_STOCK" : "MANUAL_ADJUSTMENT";

    const [movement] = await tx
      .insert(stockMovements)
      .values({
        productId: product.id,
        movementType: "ADJUSTMENT",
        qtyDelta: deltaDec.toFixed(3),
        balanceAfter: newStockDec.toFixed(3),
        unitCost: movementUnitCost,
        referenceType,
        notes: `[${input.adjustmentKind}] ${input.notes}`,
        createdBy: actorUserId,
      })
      .returning();

    return {
      beforeStock: product.currentStock,
      beforeAvgCost: product.weightedAvgCost,
      product: updatedProduct!,
      movement: movement!,
    };
  });

  await recordAuditLog({
    actorId: actorUserId,
    action: "STOCK_ADJUSTED",
    entityType: "product",
    entityId: txResult.product.id,
    beforeState: {
      currentStock: txResult.beforeStock,
      weightedAvgCost: txResult.beforeAvgCost,
    },
    afterState: {
      currentStock: txResult.product.currentStock,
      weightedAvgCost: txResult.product.weightedAvgCost,
      adjustmentKind: input.adjustmentKind,
      qtyDelta: deltaDec.toFixed(3),
    },
    req,
  });

  return {
    product: txResult.product,
    movement: txResult.movement,
  };
}
