import crypto from "node:crypto";
import { and, desc, eq, gt, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../common/errors/AppError.js";
import { dec, toMoneyString, toQtyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import {
  customerPaymentAllocations,
  customerPayments,
  customers,
  products,
  saleItems,
  saleReturnItems,
  saleReturns,
  sales,
  stockMovements,
  users,
} from "../../db/schema/index.js";
import {
  claimIdempotencyInTx,
  completeIdempotencyInTx,
} from "../../middleware/idempotency.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateSaleInput,
  ListSalesQuery,
  ReturnSaleInput,
  VoidSaleInput,
} from "./sales.schema.js";

function generateDocNo(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${datePart}-${suffix}`;
}

export async function listSales(query: ListSalesQuery, canViewProfit: boolean) {
  const conditions = [];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(sales.invoiceNo, pattern),
        ilike(customers.name, pattern),
        ilike(customers.phone, pattern),
      )!,
    );
  }
  if (query.customerId) conditions.push(eq(sales.customerId, query.customerId));
  if (query.defaultSaleMode) conditions.push(eq(sales.defaultSaleMode, query.defaultSaleMode));
  if (query.paymentStatus) conditions.push(eq(sales.paymentStatus, query.paymentStatus));
  if (query.status) conditions.push(eq(sales.status, query.status));
  if (query.unpaidOnly) {
    conditions.push(and(eq(sales.status, "COMPLETED"), gt(sales.dueAmount, "0.00"))!);
  }
  if (query.from) conditions.push(gte(sales.createdAt, new Date(`${query.from}T00:00:00.000+06:00`)));
  if (query.to) conditions.push(lte(sales.createdAt, new Date(`${query.to}T23:59:59.999+06:00`)));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: sales.id,
        invoiceNo: sales.invoiceNo,
        customerId: sales.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        defaultSaleMode: sales.defaultSaleMode,
        subtotalAmount: sales.subtotalAmount,
        discountAmount: sales.discountAmount,
        totalAmount: sales.totalAmount,
        paidAmount: sales.paidAmount,
        dueAmount: sales.dueAmount,
        paymentStatus: sales.paymentStatus,
        status: sales.status,
        creditLimitOverridden: sales.creditLimitOverridden,
        createdByName: users.name,
        createdAt: sales.createdAt,
        itemCount: sql<number>`(SELECT count(*)::int FROM sale_items si WHERE si.sale_id = ${sales.id})`,
        ...(canViewProfit
          ? {
              totalCost: sql<string>`COALESCE((SELECT SUM(si.qty * si.unit_cost_snapshot)::numeric(14,2) FROM sale_items si WHERE si.sale_id = ${sales.id}), 0)::text`,
            }
          : {}),
      })
      .from(sales)
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .innerJoin(users, eq(sales.createdBy, users.id))
      .where(whereClause)
      .orderBy(desc(sales.createdAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(sales)
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function getSaleById(
  saleId: string,
  canViewProfit: boolean,
  executor: Pick<typeof db, "select"> = db,
) {
  const rows = await executor
    .select({
      id: sales.id,
      invoiceNo: sales.invoiceNo,
      customerId: sales.customerId,
      customerName: customers.name,
      customerPhone: customers.phone,
      customerAddress: customers.address,
      customerType: customers.customerType,
      defaultSaleMode: sales.defaultSaleMode,
      subtotalAmount: sales.subtotalAmount,
      discountAmount: sales.discountAmount,
      totalAmount: sales.totalAmount,
      paidAmount: sales.paidAmount,
      dueAmount: sales.dueAmount,
      paymentStatus: sales.paymentStatus,
      status: sales.status,
      creditLimitOverridden: sales.creditLimitOverridden,
      notes: sales.notes,
      createdByName: users.name,
      voidedAt: sales.voidedAt,
      voidReason: sales.voidReason,
      createdAt: sales.createdAt,
    })
    .from(sales)
    .innerJoin(customers, eq(sales.customerId, customers.id))
    .innerJoin(users, eq(sales.createdBy, users.id))
    .where(eq(sales.id, saleId))
    .limit(1);

  const sale = rows[0];
  if (!sale) {
    throw new NotFoundError("Sales invoice not found", "SALE_NOT_FOUND");
  }

  const [items, payments] = await Promise.all([
    executor
      .select({
        id: saleItems.id,
        productId: saleItems.productId,
        productName: products.name,
        productNameBn: products.nameBn,
        productSku: products.sku,
        unitLabel: products.unitLabel,
        saleMode: saleItems.saleMode,
        qty: saleItems.qty,
        suggestedPriceSnapshot: saleItems.suggestedPriceSnapshot,
        unitPrice: saleItems.unitPrice,
        lineTotal: saleItems.lineTotal,
        isBelowSuggested: saleItems.isBelowSuggested,
        ...(canViewProfit
          ? {
              unitCostSnapshot: saleItems.unitCostSnapshot,
              isBelowCost: saleItems.isBelowCost,
            }
          : {}),
      })
      .from(saleItems)
      .innerJoin(products, eq(saleItems.productId, products.id))
      .where(eq(saleItems.saleId, saleId)),
    executor
      .select({
        allocationId: customerPaymentAllocations.id,
        paymentId: customerPayments.id,
        receiptNo: customerPayments.receiptNo,
        allocatedAmount: customerPaymentAllocations.allocatedAmount,
        paymentMethod: customerPayments.paymentMethod,
        status: customerPayments.status,
        paidAt: customerPayments.paidAt,
      })
      .from(customerPaymentAllocations)
      .innerJoin(
        customerPayments,
        eq(customerPaymentAllocations.customerPaymentId, customerPayments.id),
      )
      .where(eq(customerPaymentAllocations.saleId, saleId))
      .orderBy(desc(customerPayments.paidAt)),
  ]);

  return {
    ...sale,
    items,
    payments,
  };
}

export async function createDualModeSale(input: CreateSaleInput, req: Request) {
  const canViewProfit =
    req.auth?.permissions.has(PERMISSIONS.REPORTS_VIEW_PROFIT) ||
    req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST) ||
    false;

  const canBypassMinPrice =
    req.auth?.permissions.has(PERMISSIONS.REPORTS_VIEW_PROFIT) ||
    req.auth?.permissions.has(PERMISSIONS.SALES_VOID) ||
    false;

  const hasCreditOverridePerm =
    req.auth?.permissions.has(PERMISSIONS.SALES_OVERRIDE_CREDIT_LIMIT) ?? false;

  const txResult = await db.transaction(async (tx) => {
    const idem = await claimIdempotencyInTx(tx, req);
    if (idem.cached) {
      return {
        statusCode: idem.cached.statusCode,
        body: idem.cached.responseBody,
        replayed: true as const,
        fullSale: null,
      };
    }

    // 1. Lock customer row
    const custRes = await tx.execute(
      sql`SELECT id, name, current_due, credit_limit, is_walk_in, is_active FROM customers WHERE id = ${input.customerId} FOR UPDATE`,
    );
    const customer = custRes.rows[0] as
      | {
          id: string;
          name: string;
          current_due: string;
          credit_limit: string | null;
          is_walk_in: boolean;
          is_active: boolean;
        }
      | undefined;

    if (!customer) {
      throw new NotFoundError("Customer not found", "CUSTOMER_NOT_FOUND");
    }
    if (!customer.is_active) {
      throw new ConflictError("Selected customer account is inactive", "CUSTOMER_INACTIVE");
    }

    // 2. Lock unique products in deterministic sorted UUID order
    const uniqueProductIds = Array.from(new Set(input.items.map((i) => i.productId))).sort();
    const lockedProductsRes = await tx.execute(
      sql`SELECT id, name, current_stock, weighted_avg_cost, suggested_single_price, suggested_bulk_price, min_single_price, min_bulk_price FROM products WHERE id IN (${sql.join(
        uniqueProductIds.map((id) => sql`${id}`),
        sql`, `,
      )}) AND deleted_at IS NULL ORDER BY id FOR UPDATE`,
    );

    const productStateMap = new Map<
      string,
      {
        id: string;
        name: string;
        stock: ReturnType<typeof dec>;
        avgCost: ReturnType<typeof dec>;
        singleSuggested: ReturnType<typeof dec>;
        bulkSuggested: ReturnType<typeof dec>;
        minSingle: ReturnType<typeof dec> | null;
        minBulk: ReturnType<typeof dec> | null;
      }
    >();

    for (const row of lockedProductsRes.rows as Array<{
      id: string;
      name: string;
      current_stock: string;
      weighted_avg_cost: string;
      suggested_single_price: string;
      suggested_bulk_price: string;
      min_single_price: string | null;
      min_bulk_price: string | null;
    }>) {
      productStateMap.set(row.id, {
        id: row.id,
        name: row.name,
        stock: dec(row.current_stock),
        avgCost: dec(row.weighted_avg_cost),
        singleSuggested: dec(row.suggested_single_price),
        bulkSuggested: dec(row.suggested_bulk_price),
        minSingle: row.min_single_price !== null ? dec(row.min_single_price) : null,
        minBulk: row.min_bulk_price !== null ? dec(row.min_bulk_price) : null,
      });
    }

    if (productStateMap.size !== uniqueProductIds.length) {
      throw new NotFoundError("One or more products were not found", "PRODUCT_NOT_FOUND");
    }

    // 3. Validate stock and compute line snapshots
    let subtotalDec = dec(0);
    const preparedLines = input.items.map((item) => {
      const state = productStateMap.get(item.productId)!;
      const qtyDec = dec(item.qty);
      if (state.stock.lessThan(qtyDec)) {
        throw new ConflictError(
          `Insufficient stock for "${state.name}" (available: ${state.stock.toString()}, requested: ${qtyDec.toString()})`,
          "INSUFFICIENT_STOCK",
        );
      }

      const unitPriceDec = dec(item.unitPrice).toDecimalPlaces(2);
      const minAllowed = item.saleMode === "BULK" ? state.minBulk : state.minSingle;
      if (!canBypassMinPrice && minAllowed !== null && unitPriceDec.lessThan(minAllowed)) {
        throw new BadRequestError(
          `Unit price (${toMoneyString(unitPriceDec)}) for "${state.name}" is below minimum allowed price (${toMoneyString(minAllowed)})`,
          "PRICE_BELOW_MINIMUM",
        );
      }
      const suggestedDec =
        item.saleMode === "BULK" ? state.bulkSuggested : state.singleSuggested;
      const lineTotalDec = qtyDec.mul(unitPriceDec).toDecimalPlaces(2);

      state.stock = state.stock.minus(qtyDec);
      subtotalDec = subtotalDec.plus(lineTotalDec);

      return {
        productId: item.productId,
        saleMode: item.saleMode,
        qtyDec,
        suggestedDec,
        unitPriceDec,
        unitCostDec: state.avgCost,
        lineTotalDec,
        isBelowSuggested: unitPriceDec.lessThan(suggestedDec),
        isBelowCost: unitPriceDec.lessThan(state.avgCost),
        balanceAfter: state.stock,
      };
    });

    const discountDec = dec(input.discountAmount).toDecimalPlaces(2);
    if (discountDec.greaterThan(subtotalDec)) {
      throw new BadRequestError(
        `Discount (${discountDec.toFixed(2)}) cannot exceed subtotal (${subtotalDec.toFixed(2)})`,
        "DISCOUNT_EXCEEDS_SUBTOTAL",
      );
    }

    const totalDec = subtotalDec.minus(discountDec);
    const paidDec = dec(input.paidAmount).toDecimalPlaces(2);
    if (paidDec.greaterThan(totalDec)) {
      throw new BadRequestError(
        `Paid amount (${paidDec.toFixed(2)}) cannot exceed invoice total (${totalDec.toFixed(2)})`,
        "PAID_EXCEEDS_TOTAL",
      );
    }

    const dueDec = totalDec.minus(paidDec);
    const paymentStatus = dueDec.equals(0)
      ? "PAID"
      : paidDec.equals(0)
        ? "DUE"
        : "PARTIAL";

    // 4. Baki & Credit Limit enforcement
    let creditLimitOverridden = false;
    if (dueDec.greaterThan(0)) {
      if (customer.is_walk_in) {
        throw new BadRequestError(
          "Walk-in Customer cannot buy on Baki credit. Collect full amount or choose a named customer.",
          "WALK_IN_NO_BAKI",
        );
      }

      if (customer.credit_limit !== null) {
        const limitDec = dec(customer.credit_limit);
        const projectedDue = dec(customer.current_due).plus(dueDec);
        if (projectedDue.greaterThan(limitDec)) {
          if (!input.overrideCreditLimit) {
            throw new ConflictError(
              `Baki sale pushes "${customer.name}" to ৳${projectedDue.toFixed(2)}, exceeding credit limit ৳${limitDec.toFixed(2)}`,
              "CREDIT_LIMIT_EXCEEDED",
            );
          }
          if (!hasCreditOverridePerm) {
            throw new ForbiddenError(
              "Overriding customer credit limit requires Manager or Owner permission",
              "FORBIDDEN_CREDIT_OVERRIDE",
            );
          }
          creditLimitOverridden = true;
        }
      }

      const nextCustomerDue = dec(customer.current_due).plus(dueDec);
      await tx
        .update(customers)
        .set({
          currentDue: toMoneyString(nextCustomerDue),
          updatedAt: new Date(),
        })
        .where(eq(customers.id, input.customerId));
    }

    // 5. Insert Sale & Sale Items + Update Stock & Movements
    const invoiceNo = generateDocNo("INV");
    const saleRows = await tx
      .insert(sales)
      .values({
        invoiceNo,
        customerId: input.customerId,
        defaultSaleMode: input.defaultSaleMode,
        subtotalAmount: toMoneyString(subtotalDec),
        discountAmount: toMoneyString(discountDec),
        totalAmount: toMoneyString(totalDec),
        paidAmount: toMoneyString(paidDec),
        dueAmount: toMoneyString(dueDec),
        paymentStatus,
        status: "COMPLETED",
        creditLimitOverridden,
        notes: input.notes ?? null,
        createdBy: req.auth!.userId,
      })
      .returning({ id: sales.id });

    const saleId = saleRows[0]!.id;

    for (const line of preparedLines) {
      await tx.insert(saleItems).values({
        saleId,
        productId: line.productId,
        saleMode: line.saleMode,
        qty: toQtyString(line.qtyDec),
        suggestedPriceSnapshot: toMoneyString(line.suggestedDec),
        unitPrice: toMoneyString(line.unitPriceDec),
        unitCostSnapshot: toMoneyString(line.unitCostDec),
        lineTotal: toMoneyString(line.lineTotalDec),
        isBelowSuggested: line.isBelowSuggested,
        isBelowCost: line.isBelowCost,
      });

      await tx
        .update(products)
        .set({
          currentStock: toQtyString(line.balanceAfter),
          updatedAt: new Date(),
        })
        .where(eq(products.id, line.productId));

      await tx.insert(stockMovements).values({
        productId: line.productId,
        movementType: "SALE_OUT",
        qtyDelta: toQtyString(line.qtyDec.negated()),
        balanceAfter: toQtyString(line.balanceAfter),
        unitCost: toMoneyString(line.unitCostDec),
        referenceType: "SALE",
        referenceId: saleId,
        notes: `${line.saleMode} sale via ${invoiceNo}`,
        createdBy: req.auth!.userId,
      });
    }

    // 6. If paid partially or fully at POS, create Customer Payment Receipt + Allocation
    if (paidDec.greaterThan(0)) {
      const paymentRows = await tx
        .insert(customerPayments)
        .values({
          receiptNo: generateDocNo("RCP"),
          customerId: input.customerId,
          saleId,
          amount: toMoneyString(paidDec),
          paymentMethod: input.paymentMethod,
          referenceNo: input.referenceNo ?? null,
          notes: `Payment at POS (${invoiceNo})`,
          status: "COMPLETED",
          receivedBy: req.auth!.userId,
        })
        .returning({ id: customerPayments.id });

      await tx.insert(customerPaymentAllocations).values({
        customerPaymentId: paymentRows[0]!.id,
        saleId,
        allocatedAmount: toMoneyString(paidDec),
      });
    }

    const fullSale = await getSaleById(saleId, canViewProfit, tx);
    const responseEnvelope = { success: true, data: fullSale };
    await completeIdempotencyInTx(tx, idem.recordId!, 201, responseEnvelope);

    return {
      statusCode: 201,
      body: responseEnvelope,
      replayed: false as const,
      fullSale,
    };
  });

  if (txResult.replayed) {
    return { statusCode: txResult.statusCode, body: txResult.body, replayed: true };
  }

  const fullSale = txResult.fullSale!;

  await recordAuditLog({
    actorId: req.auth!.userId,
    action: "SALE_CREATED",
    entityType: "sale",
    entityId: fullSale.id,
    afterState: {
      invoiceNo: fullSale.invoiceNo,
      customerId: input.customerId,
      defaultSaleMode: fullSale.defaultSaleMode,
      totalAmount: fullSale.totalAmount,
      paidAmount: fullSale.paidAmount,
      dueAmount: fullSale.dueAmount,
      creditLimitOverridden: fullSale.creditLimitOverridden,
    },
    req,
  });

  return { statusCode: 201, body: txResult.body, replayed: false };
}

export async function voidSale(saleId: string, input: VoidSaleInput, req: Request) {
  const canViewProfit =
    req.auth?.permissions.has(PERMISSIONS.REPORTS_VIEW_PROFIT) ||
    req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST) ||
    false;

  await db.transaction(async (tx) => {
    const sRes = await tx.execute(
      sql`SELECT id, invoice_no, customer_id, paid_amount, due_amount, status FROM sales WHERE id = ${saleId} FOR UPDATE`,
    );
    const sale = sRes.rows[0] as
      | {
          id: string;
          invoice_no: string;
          customer_id: string;
          paid_amount: string;
          due_amount: string;
          status: string;
        }
      | undefined;

    if (!sale) {
      throw new NotFoundError("Sales invoice not found", "SALE_NOT_FOUND");
    }
    if (sale.status === "VOIDED") {
      throw new ConflictError("Sales invoice is already voided", "ALREADY_VOIDED");
    }

    // Inspect linked completed payment allocations
    const linkedAllocs = await tx
      .select({
        paymentId: customerPayments.id,
        receiptNo: customerPayments.receiptNo,
        paymentAmount: customerPayments.amount,
        allocatedAmount: customerPaymentAllocations.allocatedAmount,
        allocCount: sql<number>`(SELECT count(*)::int FROM customer_payment_allocations cpa WHERE cpa.customer_payment_id = ${customerPayments.id})`,
      })
      .from(customerPaymentAllocations)
      .innerJoin(
        customerPayments,
        eq(customerPaymentAllocations.customerPaymentId, customerPayments.id),
      )
      .where(
        and(
          eq(customerPaymentAllocations.saleId, saleId),
          eq(customerPayments.status, "COMPLETED"),
        ),
      );

    for (const alloc of linkedAllocs) {
      if (alloc.allocCount > 1 || dec(alloc.paymentAmount).greaterThan(dec(alloc.allocatedAmount))) {
        throw new ConflictError(
          `Void multi-invoice Baki receipt ${alloc.receiptNo} first before voiding this invoice`,
          "HAS_MULTI_INVOICE_PAYMENT",
        );
      }
      await tx
        .update(customerPayments)
        .set({
          status: "VOIDED",
          voidedAt: new Date(),
          voidedBy: req.auth!.userId,
          voidReason: `Invoice ${sale.invoice_no} voided: ${input.reason}`,
        })
        .where(eq(customerPayments.id, alloc.paymentId));
    }

    const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    const uniqueProductIds = Array.from(new Set(items.map((i) => i.productId))).sort();
    const lockedProductsRes = await tx.execute(
      sql`SELECT id, current_stock FROM products WHERE id IN (${sql.join(
        uniqueProductIds.map((id) => sql`${id}`),
        sql`, `,
      )}) ORDER BY id FOR UPDATE`,
    );

    const stockMap = new Map<string, ReturnType<typeof dec>>();
    for (const row of lockedProductsRes.rows as Array<{ id: string; current_stock: string }>) {
      stockMap.set(row.id, dec(row.current_stock));
    }

    for (const item of items) {
      const nextStock = (stockMap.get(item.productId) ?? dec(0)).plus(dec(item.qty));
      stockMap.set(item.productId, nextStock);

      await tx
        .update(products)
        .set({ currentStock: toQtyString(nextStock), updatedAt: new Date() })
        .where(eq(products.id, item.productId));

      await tx.insert(stockMovements).values({
        productId: item.productId,
        movementType: "SALE_VOID_IN",
        qtyDelta: toQtyString(dec(item.qty)),
        balanceAfter: toQtyString(nextStock),
        unitCost: item.unitCostSnapshot,
        referenceType: "SALE",
        referenceId: saleId,
        notes: `Voided sale ${sale.invoice_no}: ${input.reason}`,
        createdBy: req.auth!.userId,
      });
    }

    if (dec(sale.due_amount).greaterThan(0)) {
      const custRes = await tx.execute(
        sql`SELECT current_due FROM customers WHERE id = ${sale.customer_id} FOR UPDATE`,
      );
      const cust = custRes.rows[0] as { current_due: string };
      const nextDue = dec(cust.current_due).minus(dec(sale.due_amount));
      await tx
        .update(customers)
        .set({
          currentDue: toMoneyString(nextDue.lessThan(0) ? 0 : nextDue),
          updatedAt: new Date(),
        })
        .where(eq(customers.id, sale.customer_id));
    }

    await tx
      .update(sales)
      .set({
        status: "VOIDED",
        voidedAt: new Date(),
        voidedBy: req.auth!.userId,
        voidReason: input.reason,
        updatedAt: new Date(),
      })
      .where(eq(sales.id, saleId));
  });

  await recordAuditLog({
    actorId: req.auth!.userId,
    action: "SALE_VOIDED",
    entityType: "sale",
    entityId: saleId,
    severity: "WARN",
    metadata: { reason: input.reason },
    req,
  });

  return getSaleById(saleId, canViewProfit);
}

export async function returnSaleItems(saleId: string, input: ReturnSaleInput, req: Request) {
  const canViewProfit =
    req.auth?.permissions.has(PERMISSIONS.REPORTS_VIEW_PROFIT) ||
    req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST) ||
    false;

  let auditSummary: Record<string, unknown> = {};

  const txResult = await db.transaction(async (tx) => {
    const claim = await claimIdempotencyInTx(tx, req);
    if (claim.cached) {
      return {
        replay: true as const,
        statusCode: claim.cached.statusCode,
        body: claim.cached.responseBody,
      };
    }

    const sRes = await tx.execute(
      sql`SELECT id, invoice_no, customer_id, subtotal_amount, discount_amount, total_amount, paid_amount, due_amount, status, notes FROM sales WHERE id = ${saleId} FOR UPDATE`,
    );
    const sale = sRes.rows[0] as
      | {
          id: string;
          invoice_no: string;
          customer_id: string;
          subtotal_amount: string;
          discount_amount: string;
          total_amount: string;
          paid_amount: string;
          due_amount: string;
          status: string;
          notes: string | null;
        }
      | undefined;

    if (!sale) {
      throw new NotFoundError("Sales invoice not found", "SALE_NOT_FOUND");
    }
    if (sale.status === "VOIDED") {
      throw new ConflictError("Cannot return items on a voided invoice", "ALREADY_VOIDED");
    }

    const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    const itemsById = new Map(items.map((item) => [item.id, item]));

    // Validate requested return lines
    const returnMap = new Map<string, ReturnType<typeof dec>>();
    for (const reqItem of input.items) {
      const existingItem = itemsById.get(reqItem.saleItemId);
      if (!existingItem) {
        throw new BadRequestError("Sale item does not belong to this invoice", "INVALID_SALE_ITEM");
      }
      const nextReturnQty = (returnMap.get(reqItem.saleItemId) ?? dec(0)).plus(
        dec(reqItem.returnQty),
      );
      if (nextReturnQty.greaterThan(dec(existingItem.qty))) {
        throw new BadRequestError(
          `Return quantity (${toQtyString(nextReturnQty)}) exceeds sold quantity (${existingItem.qty})`,
          "RETURN_QTY_EXCEEDS_SOLD",
        );
      }
      returnMap.set(reqItem.saleItemId, nextReturnQty);
    }

    // Lock involved products in deterministic order
    const uniqueProductIds = Array.from(
      new Set(
        Array.from(returnMap.keys()).map((id) => itemsById.get(id)!.productId),
      ),
    ).sort();

    const lockedProductsRes = await tx.execute(
      sql`SELECT id, current_stock FROM products WHERE id IN (${sql.join(uniqueProductIds.map((id) => sql`${id}`), sql`, `)}) ORDER BY id FOR UPDATE`,
    );
    const productStockMap = new Map<string, ReturnType<typeof dec>>();
    for (const row of lockedProductsRes.rows as Array<{ id: string; current_stock: string }>) {
      productStockMap.set(row.id, dec(row.current_stock));
    }

    let remainingSubtotal = dec(0);
    let totalReturnAmountDec = dec(0);
    const returnedLog: Array<{
      saleItemId: string;
      productId: string;
      qty: string;
      unitPrice: string;
      amount: string;
    }> = [];

    for (const item of items) {
      const retQty = returnMap.get(item.id) ?? dec(0);
      const soldQty = dec(item.qty);
      const unitPrice = dec(item.unitPrice);
      const remQty = soldQty.minus(retQty);

      if (retQty.greaterThan(0)) {
        const retAmt = retQty.mul(unitPrice).toDecimalPlaces(2);
        totalReturnAmountDec = totalReturnAmountDec.plus(retAmt);
        returnedLog.push({
          saleItemId: item.id,
          productId: item.productId,
          qty: toQtyString(retQty),
          unitPrice: toMoneyString(unitPrice),
          amount: toMoneyString(retAmt),
        });
      }

      if (remQty.greaterThan(0)) {
        remainingSubtotal = remainingSubtotal.plus(remQty.mul(unitPrice).toDecimalPlaces(2));
      }
    }

    const isFullReturn = remainingSubtotal.lessThanOrEqualTo(0);
    if (isFullReturn && !req.auth?.permissions.has(PERMISSIONS.SALES_VOID)) {
      throw new ForbiddenError(
        "Full invoice return voids the invoice and requires sales:void permission",
        "INSUFFICIENT_PERMISSIONS",
      );
    }

    const oldTotal = dec(sale.total_amount);
    const oldPaid = dec(sale.paid_amount);
    const oldDue = dec(sale.due_amount);

    const movementBatch: Array<typeof stockMovements.$inferInsert> = [];

    for (const item of items) {
      const retQty = returnMap.get(item.id) ?? dec(0);
      const soldQty = dec(item.qty);
      const unitPrice = dec(item.unitPrice);

      if (retQty.greaterThan(0)) {
        const prevStock = productStockMap.get(item.productId)!;
        const nextStock = prevStock.plus(retQty);
        productStockMap.set(item.productId, nextStock);

        await tx
          .update(products)
          .set({ currentStock: toQtyString(nextStock), updatedAt: new Date() })
          .where(eq(products.id, item.productId));

        movementBatch.push({
          productId: item.productId,
          movementType: "SALE_VOID_IN",
          qtyDelta: toQtyString(retQty),
          balanceAfter: toQtyString(nextStock),
          unitCost: item.unitCostSnapshot,
          referenceType: "SALE",
          referenceId: saleId,
          notes: `Return on ${sale.invoice_no}: ${input.reason}`,
          createdBy: req.auth!.userId,
        });
      }

      if (!isFullReturn) {
        const remQty = soldQty.minus(retQty);
        if (remQty.greaterThan(0)) {
          if (retQty.greaterThan(0)) {
            const remLineTotal = remQty.mul(unitPrice).toDecimalPlaces(2);
            await tx
              .update(saleItems)
              .set({
                qty: toQtyString(remQty),
                lineTotal: toMoneyString(remLineTotal),
              })
              .where(eq(saleItems.id, item.id));
          }
        } else {
          await tx.delete(saleItems).where(eq(saleItems.id, item.id));
        }
      }
    }

    if (movementBatch.length > 0) {
      await tx.insert(stockMovements).values(movementBatch);
    }

    if (isFullReturn) {
      // Full return -> check multi-invoice payments, preserve sale_items, void invoice & 1:1 receipt
      const linkedAllocs = await tx
        .select({
          paymentId: customerPayments.id,
          receiptNo: customerPayments.receiptNo,
          paymentAmount: customerPayments.amount,
          allocatedAmount: customerPaymentAllocations.allocatedAmount,
          allocCount: sql<number>`(SELECT count(*)::int FROM customer_payment_allocations cpa WHERE cpa.customer_payment_id = ${customerPayments.id})`,
        })
        .from(customerPaymentAllocations)
        .innerJoin(
          customerPayments,
          eq(customerPaymentAllocations.customerPaymentId, customerPayments.id),
        )
        .where(
          and(
            eq(customerPaymentAllocations.saleId, saleId),
            eq(customerPayments.status, "COMPLETED"),
          ),
        );

      for (const alloc of linkedAllocs) {
        if (alloc.allocCount > 1 || dec(alloc.paymentAmount).greaterThan(dec(alloc.allocatedAmount))) {
          throw new ConflictError(
            `Void multi-invoice Baki receipt ${alloc.receiptNo} first before full return`,
            "HAS_MULTI_INVOICE_PAYMENT",
          );
        }
        await tx
          .update(customerPayments)
          .set({
            status: "VOIDED",
            voidedAt: new Date(),
            voidedBy: req.auth!.userId,
            voidReason: `Full return on ${sale.invoice_no}: ${input.reason}`,
          })
          .where(eq(customerPayments.id, alloc.paymentId));
      }

      if (oldDue.greaterThan(0)) {
        const custRes = await tx.execute(
          sql`SELECT current_due FROM customers WHERE id = ${sale.customer_id} FOR UPDATE`,
        );
        const cust = custRes.rows[0] as { current_due: string };
        const nextDue = dec(cust.current_due).minus(oldDue);
        await tx
          .update(customers)
          .set({
            currentDue: toMoneyString(nextDue.lessThan(0) ? 0 : nextDue),
            updatedAt: new Date(),
          })
          .where(eq(customers.id, sale.customer_id));
      }

      await tx
        .update(sales)
        .set({
          status: "VOIDED",
          voidedAt: new Date(),
          voidedBy: req.auth!.userId,
          voidReason: `Full Return: ${input.reason}`,
          updatedAt: new Date(),
        })
        .where(eq(sales.id, saleId));

      const [retHeader] = await tx
        .insert(saleReturns)
        .values({
          returnNo: generateDocNo("RET"),
          saleId,
          customerId: sale.customer_id,
          totalReturnAmount: toMoneyString(totalReturnAmountDec),
          dueReducedAmount: toMoneyString(oldDue),
          cashRefundAmount: toMoneyString(oldPaid),
          isFullReturn: true,
          reason: input.reason,
          createdBy: req.auth!.userId,
        })
        .returning({ id: saleReturns.id });

      await tx.insert(saleReturnItems).values(
        returnedLog.map((rl) => ({
          saleReturnId: retHeader!.id,
          saleItemId: rl.saleItemId,
          productId: rl.productId,
          returnQty: rl.qty,
          unitPriceSnapshot: rl.unitPrice,
          returnAmount: rl.amount,
        })),
      );

      auditSummary = {
        fullReturn: true,
        returnedItems: returnedLog,
        dueReduced: toMoneyString(oldDue),
        cashRefunded: toMoneyString(oldPaid),
      };
    } else {
      // Partial return -> recalculate invoice totals, reduce customer Baki, & reconcile 1:1 receipt if cash refunded
      const oldDiscount = dec(sale.discount_amount);
      const nextDiscount = oldDiscount.greaterThan(remainingSubtotal)
        ? remainingSubtotal
        : oldDiscount;
      const nextTotal = remainingSubtotal.minus(nextDiscount).toDecimalPlaces(2);
      const totalReduction = oldTotal.minus(nextTotal);
      const dueReduction = oldDue.greaterThan(totalReduction) ? totalReduction : oldDue;
      const nextDue = oldDue.minus(dueReduction).toDecimalPlaces(2);
      const nextPaid = nextTotal.minus(nextDue).toDecimalPlaces(2);
      const cashRefund = oldPaid.minus(nextPaid).toDecimalPlaces(2);

      const nextPaymentStatus = nextDue.equals(0)
        ? "PAID"
        : nextPaid.equals(0)
          ? "DUE"
          : "PARTIAL";

      if (dueReduction.greaterThan(0)) {
        const custRes = await tx.execute(
          sql`SELECT current_due FROM customers WHERE id = ${sale.customer_id} FOR UPDATE`,
        );
        const cust = custRes.rows[0] as { current_due: string };
        const nextCustDue = dec(cust.current_due).minus(dueReduction);
        await tx
          .update(customers)
          .set({
            currentDue: toMoneyString(nextCustDue.lessThan(0) ? 0 : nextCustDue),
            updatedAt: new Date(),
          })
          .where(eq(customers.id, sale.customer_id));
      }

      if (cashRefund.greaterThan(0)) {
        const linkedAllocs = await tx
          .select({
            allocationId: customerPaymentAllocations.id,
            paymentId: customerPayments.id,
            paymentAmount: customerPayments.amount,
            allocatedAmount: customerPaymentAllocations.allocatedAmount,
            allocCount: sql<number>`(SELECT count(*)::int FROM customer_payment_allocations cpa WHERE cpa.customer_payment_id = ${customerPayments.id})`,
          })
          .from(customerPaymentAllocations)
          .innerJoin(
            customerPayments,
            eq(customerPaymentAllocations.customerPaymentId, customerPayments.id),
          )
          .where(
            and(
              eq(customerPaymentAllocations.saleId, saleId),
              eq(customerPayments.status, "COMPLETED"),
            ),
          )
          .orderBy(desc(customerPayments.paidAt));

        let remainingRefund = cashRefund;
        for (const alloc of linkedAllocs) {
          if (remainingRefund.lessThanOrEqualTo(0)) break;
          const allocAmt = dec(alloc.allocatedAmount);
          const paymentAmt = dec(alloc.paymentAmount);
          const minAmt = remainingRefund.lessThan(allocAmt) ? remainingRefund : allocAmt;
          const deduct = minAmt.lessThan(paymentAmt) ? minAmt : paymentAmt;
          if (deduct.lessThanOrEqualTo(0)) continue;

          const nextAllocAmt = allocAmt.minus(deduct);
          const nextPaymentAmt = paymentAmt.minus(deduct);
          remainingRefund = remainingRefund.minus(deduct);

          if (nextPaymentAmt.lessThanOrEqualTo(0)) {
            await tx
              .delete(customerPaymentAllocations)
              .where(eq(customerPaymentAllocations.id, alloc.allocationId));
            await tx
              .update(customerPayments)
              .set({
                status: "VOIDED",
                voidedAt: new Date(),
                voidedBy: req.auth!.userId,
                voidReason: `Refunded via partial return on ${sale.invoice_no}: ${input.reason}`,
              })
              .where(eq(customerPayments.id, alloc.paymentId));
          } else {
            await tx
              .update(customerPayments)
              .set({ amount: toMoneyString(nextPaymentAmt) })
              .where(eq(customerPayments.id, alloc.paymentId));
            if (nextAllocAmt.lessThanOrEqualTo(0)) {
              await tx
                .delete(customerPaymentAllocations)
                .where(eq(customerPaymentAllocations.id, alloc.allocationId));
            } else {
              await tx
                .update(customerPaymentAllocations)
                .set({ allocatedAmount: toMoneyString(nextAllocAmt) })
                .where(eq(customerPaymentAllocations.id, alloc.allocationId));
            }
          }
        }
      }

      const returnNote = `[Return: ${input.reason}${cashRefund.greaterThan(0) ? ` · Refund ${toMoneyString(cashRefund)}` : ""}]`;
      const mergedNotes = sale.notes ? `${sale.notes}\n${returnNote}` : returnNote;

      await tx
        .update(sales)
        .set({
          subtotalAmount: toMoneyString(remainingSubtotal),
          discountAmount: toMoneyString(nextDiscount),
          totalAmount: toMoneyString(nextTotal),
          paidAmount: toMoneyString(nextPaid),
          dueAmount: toMoneyString(nextDue),
          paymentStatus: nextPaymentStatus,
          notes: mergedNotes.slice(0, 1000),
          updatedAt: new Date(),
        })
        .where(eq(sales.id, saleId));

      const [retHeader] = await tx
        .insert(saleReturns)
        .values({
          returnNo: generateDocNo("RET"),
          saleId,
          customerId: sale.customer_id,
          totalReturnAmount: toMoneyString(totalReturnAmountDec),
          dueReducedAmount: toMoneyString(dueReduction),
          cashRefundAmount: toMoneyString(cashRefund),
          isFullReturn: false,
          reason: input.reason,
          createdBy: req.auth!.userId,
        })
        .returning({ id: saleReturns.id });

      await tx.insert(saleReturnItems).values(
        returnedLog.map((rl) => ({
          saleReturnId: retHeader!.id,
          saleItemId: rl.saleItemId,
          productId: rl.productId,
          returnQty: rl.qty,
          unitPriceSnapshot: rl.unitPrice,
          returnAmount: rl.amount,
        })),
      );

      auditSummary = {
        fullReturn: false,
        returnedItems: returnedLog,
        dueReduced: toMoneyString(dueReduction),
        cashRefunded: toMoneyString(cashRefund),
        newTotal: toMoneyString(nextTotal),
      };
    }

    const updatedSale = await getSaleById(saleId, canViewProfit, tx);
    const responseBody = {
      success: true,
      data: updatedSale,
      meta: { requestId: req.requestId },
    };
    if (claim.recordId) {
      await completeIdempotencyInTx(tx, claim.recordId, 200, responseBody);
    }
    return { replay: false as const, statusCode: 200, body: responseBody };
  });

  if (txResult.replay) {
    return { statusCode: txResult.statusCode, body: txResult.body };
  }

  await recordAuditLog({
    actorId: req.auth!.userId,
    action: "SALE_RETURNED",
    entityType: "sale",
    entityId: saleId,
    severity: "WARN",
    metadata: { reason: input.reason, ...auditSummary },
    req,
  });

  return { statusCode: txResult.statusCode, body: txResult.body };
}
