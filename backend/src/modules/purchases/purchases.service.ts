import crypto from "node:crypto";
import { and, asc, desc, eq, gt, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../common/errors/AppError.js";
import { dec, toMoneyString, toQtyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import {
  products,
  purchaseAttachments,
  purchaseItems,
  purchases,
  stockMovements,
  supplierPaymentAllocations,
  supplierPayments,
  suppliers,
  users,
} from "../../db/schema/index.js";
import { validateAndSanitizeAttachment } from "../../infrastructure/media/fileSanitizer.js";
import {
  deletePrivateFileQuietly,
  readPrivateFile,
  savePrivateFile,
} from "../../infrastructure/storage/localStorage.provider.js";
import {
  claimIdempotencyInTx,
  completeIdempotencyInTx,
} from "../../middleware/idempotency.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreatePurchaseInput,
  ListPurchasesQuery,
  VoidPurchaseInput,
} from "./purchases.schema.js";

function generateDocNo(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${datePart}-${suffix}`;
}

export async function listPurchases(query: ListPurchasesQuery) {
  const conditions = [];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(purchases.purchaseNo, pattern),
        ilike(purchases.supplierInvoiceNo, pattern),
        ilike(suppliers.name, pattern),
      )!,
    );
  }
  if (query.supplierId) conditions.push(eq(purchases.supplierId, query.supplierId));
  if (query.paymentStatus) conditions.push(eq(purchases.paymentStatus, query.paymentStatus));
  if (query.status) conditions.push(eq(purchases.status, query.status));
  if (query.unpaidOnly) {
    conditions.push(and(eq(purchases.status, "COMPLETED"), gt(purchases.dueAmount, "0.00"))!);
  }
  if (query.from) conditions.push(gte(purchases.purchaseDate, query.from));
  if (query.to) conditions.push(lte(purchases.purchaseDate, query.to));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: purchases.id,
        purchaseNo: purchases.purchaseNo,
        supplierId: purchases.supplierId,
        supplierName: suppliers.name,
        supplierCompany: suppliers.companyName,
        supplierInvoiceNo: purchases.supplierInvoiceNo,
        purchaseDate: purchases.purchaseDate,
        totalAmount: purchases.totalAmount,
        otherCostAmount: purchases.otherCostAmount,
        otherCostNote: purchases.otherCostNote,
        paidAmount: purchases.paidAmount,
        dueAmount: purchases.dueAmount,
        paymentStatus: purchases.paymentStatus,
        status: purchases.status,
        createdByName: users.name,
        createdAt: purchases.createdAt,
        itemCount: sql<number>`(SELECT count(*)::int FROM purchase_items pi WHERE pi.purchase_id = ${purchases.id})`,
        attachmentCount: sql<number>`(SELECT count(*)::int FROM purchase_attachments pa WHERE pa.purchase_id = ${purchases.id})`,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .innerJoin(users, eq(purchases.createdBy, users.id))
      .where(whereClause)
      .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function getPurchaseById(
  purchaseId: string,
  executor: Pick<typeof db, "select"> = db,
) {
  const rows = await executor
    .select({
      id: purchases.id,
      purchaseNo: purchases.purchaseNo,
      supplierId: purchases.supplierId,
      supplierName: suppliers.name,
      supplierPhone: suppliers.phone,
      supplierCompany: suppliers.companyName,
      supplierInvoiceNo: purchases.supplierInvoiceNo,
      purchaseDate: purchases.purchaseDate,
      totalAmount: purchases.totalAmount,
      otherCostAmount: purchases.otherCostAmount,
      otherCostNote: purchases.otherCostNote,
      paidAmount: purchases.paidAmount,
      dueAmount: purchases.dueAmount,
      paymentStatus: purchases.paymentStatus,
      status: purchases.status,
      notes: purchases.notes,
      createdByName: users.name,
      voidedAt: purchases.voidedAt,
      voidReason: purchases.voidReason,
      createdAt: purchases.createdAt,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .innerJoin(users, eq(purchases.createdBy, users.id))
    .where(eq(purchases.id, purchaseId))
    .limit(1);

  const purchase = rows[0];
  if (!purchase) {
    throw new NotFoundError("Purchase receive not found", "PURCHASE_NOT_FOUND");
  }

  const [items, attachments, payments] = await Promise.all([
    executor
      .select({
        id: purchaseItems.id,
        productId: purchaseItems.productId,
        productName: products.name,
        productSku: products.sku,
        unitLabel: products.unitLabel,
        qty: purchaseItems.qty,
        unitCost: purchaseItems.unitCost,
        lineTotal: purchaseItems.lineTotal,
        suggestedSinglePrice: purchaseItems.suggestedSinglePrice,
        suggestedBulkPrice: purchaseItems.suggestedBulkPrice,
      })
      .from(purchaseItems)
      .innerJoin(products, eq(purchaseItems.productId, products.id))
      .where(eq(purchaseItems.purchaseId, purchaseId)),
    executor
      .select({
        id: purchaseAttachments.id,
        originalFilename: purchaseAttachments.originalFilename,
        mimeType: purchaseAttachments.mimeType,
        fileSizeBytes: purchaseAttachments.fileSizeBytes,
        createdAt: purchaseAttachments.createdAt,
      })
      .from(purchaseAttachments)
      .where(eq(purchaseAttachments.purchaseId, purchaseId))
      .orderBy(asc(purchaseAttachments.createdAt)),
    executor
      .select({
        allocationId: supplierPaymentAllocations.id,
        paymentId: supplierPayments.id,
        voucherNo: supplierPayments.voucherNo,
        allocatedAmount: supplierPaymentAllocations.allocatedAmount,
        paymentMethod: supplierPayments.paymentMethod,
        status: supplierPayments.status,
        paidAt: supplierPayments.paidAt,
      })
      .from(supplierPaymentAllocations)
      .innerJoin(
        supplierPayments,
        eq(supplierPaymentAllocations.supplierPaymentId, supplierPayments.id),
      )
      .where(eq(supplierPaymentAllocations.purchaseId, purchaseId))
      .orderBy(desc(supplierPayments.paidAt)),
  ]);

  return {
    ...purchase,
    items,
    attachments,
    payments,
  };
}

export async function createPurchaseWithStockIn(
  input: CreatePurchaseInput,
  files: Express.Multer.File[],
  req: Request,
) {
  // 1. Validate & sanitize attachments BEFORE opening DB transaction
  const sanitizedFiles = await Promise.all(
    files.map((file) => validateAndSanitizeAttachment(file.buffer, file.originalname)),
  );

  // 2. Write sanitized files outside webroot; roll back on DB failure or replay
  const storedFiles: Array<{
    originalFilename: string;
    mimeType: string;
    storageKey: string;
    sizeBytes: number;
    sha256Checksum: string;
  }> = [];

  try {
    for (const file of sanitizedFiles) {
      const saved = await savePrivateFile("purchases", file.ext, file.buffer);
      storedFiles.push({
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        storageKey: saved.storageKey,
        sizeBytes: saved.sizeBytes,
        sha256Checksum: saved.sha256Checksum,
      });
    }

    const txResult = await db.transaction(async (tx) => {
      const idem = await claimIdempotencyInTx(tx, req);
      if (idem.cached) {
        return {
          statusCode: idem.cached.statusCode,
          body: idem.cached.responseBody,
          replayed: true as const,
          fullPurchase: null,
        };
      }

      // Lock supplier row
      const supplierRes = await tx.execute(
        sql`SELECT id, current_payable FROM suppliers WHERE id = ${input.supplierId} FOR UPDATE`,
      );
      const supplierRow = supplierRes.rows[0] as
        | { id: string; current_payable: string }
        | undefined;
      if (!supplierRow) {
        throw new NotFoundError("Supplier not found", "SUPPLIER_NOT_FOUND");
      }

      // Lock all referenced product rows in deterministic sorted UUID order
      const uniqueProductIds = Array.from(new Set(input.items.map((i) => i.productId))).sort();
      const lockedProductsRes = await tx.execute(
        sql`SELECT id, name, current_stock, weighted_avg_cost FROM products WHERE id IN (${sql.join(
          uniqueProductIds.map((id) => sql`${id}`),
          sql`, `,
        )}) AND deleted_at IS NULL ORDER BY id FOR UPDATE`,
      );

      const productStateMap = new Map<
        string,
        { id: string; name: string; stock: ReturnType<typeof dec>; avgCost: ReturnType<typeof dec> }
      >();

      for (const row of lockedProductsRes.rows as Array<{
        id: string;
        name: string;
        current_stock: string;
        weighted_avg_cost: string;
      }>) {
        productStateMap.set(row.id, {
          id: row.id,
          name: row.name,
          stock: dec(row.current_stock),
          avgCost: dec(row.weighted_avg_cost),
        });
      }

      if (productStateMap.size !== uniqueProductIds.length) {
        throw new NotFoundError("One or more products do not exist", "PRODUCT_NOT_FOUND");
      }

      let totalDec = dec(0);
      const computedItems = input.items.map((item) => {
        const qtyDec = dec(item.qty);
        const costDec = dec(item.unitCost);
        const lineTotalDec = qtyDec.mul(costDec).toDecimalPlaces(2);
        const singlePriceDec =
          item.suggestedSinglePrice !== undefined && item.suggestedSinglePrice !== null
            ? dec(item.suggestedSinglePrice)
            : null;
        const bulkPriceDec =
          item.suggestedBulkPrice !== undefined && item.suggestedBulkPrice !== null
            ? dec(item.suggestedBulkPrice)
            : null;
        totalDec = totalDec.plus(lineTotalDec);
        return {
          productId: item.productId,
          qtyDec,
          costDec,
          lineTotalDec,
          singlePriceDec,
          bulkPriceDec,
        };
      });

      const paidDec = dec(input.paidAmount);
      if (paidDec.greaterThan(totalDec)) {
        throw new BadRequestError(
          `Paid amount (${paidDec.toFixed(2)}) cannot exceed total purchase amount (${totalDec.toFixed(2)})`,
          "PAID_EXCEEDS_TOTAL",
        );
      }

      const dueDec = totalDec.minus(paidDec);
      const paymentStatus = dueDec.equals(0)
        ? "PAID"
        : paidDec.equals(0)
          ? "DUE"
          : "PARTIAL";

      const otherCostDec = dec(input.otherCostAmount ?? 0);
      const purchaseNo = generateDocNo("PUR");
      const purchaseRows = await tx
        .insert(purchases)
        .values({
          purchaseNo,
          supplierId: input.supplierId,
          supplierInvoiceNo: input.supplierInvoiceNo ?? null,
          purchaseDate: input.purchaseDate,
          totalAmount: totalDec.toFixed(2),
          otherCostAmount: otherCostDec.toFixed(2),
          otherCostNote: input.otherCostNote ?? null,
          paidAmount: paidDec.toFixed(2),
          dueAmount: dueDec.toFixed(2),
          paymentStatus,
          status: "COMPLETED",
          notes: input.notes ?? null,
          createdBy: req.auth!.userId,
        })
        .returning({ id: purchases.id });

      const purchaseId = purchaseRows[0]!.id;

      // Insert items, update stock + weighted average cost + latest pricing, and insert stock movements
      for (const item of computedItems) {
        await tx.insert(purchaseItems).values({
          purchaseId,
          productId: item.productId,
          qty: toQtyString(item.qtyDec),
          unitCost: toMoneyString(item.costDec),
          lineTotal: toMoneyString(item.lineTotalDec),
          suggestedSinglePrice: item.singlePriceDec
            ? toMoneyString(item.singlePriceDec)
            : null,
          suggestedBulkPrice: item.bulkPriceDec
            ? toMoneyString(item.bulkPriceDec)
            : null,
        });

        const state = productStateMap.get(item.productId)!;
        const oldValue = state.stock.mul(state.avgCost);
        const addedValue = item.qtyDec.mul(item.costDec);
        const nextStock = state.stock.plus(item.qtyDec);
        const nextAvgCost = nextStock.greaterThan(0)
          ? oldValue.plus(addedValue).div(nextStock).toDecimalPlaces(2)
          : item.costDec.toDecimalPlaces(2);

        state.stock = nextStock;
        state.avgCost = nextAvgCost;

        await tx
          .update(products)
          .set({
            currentStock: toQtyString(nextStock),
            weightedAvgCost: toMoneyString(nextAvgCost),
            latestPurchaseCost: toMoneyString(item.costDec),
            ...(item.singlePriceDec !== null
              ? { suggestedSinglePrice: toMoneyString(item.singlePriceDec) }
              : {}),
            ...(item.bulkPriceDec !== null
              ? { suggestedBulkPrice: toMoneyString(item.bulkPriceDec) }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(products.id, item.productId));

        await tx.insert(stockMovements).values({
          productId: item.productId,
          movementType: "PURCHASE_IN",
          qtyDelta: toQtyString(item.qtyDec),
          balanceAfter: toQtyString(nextStock),
          unitCost: toMoneyString(item.costDec),
          referenceType: "PURCHASE",
          referenceId: purchaseId,
          notes: `Stock-in via ${purchaseNo}`,
          createdBy: req.auth!.userId,
        });
      }

      // Insert attachment metadata rows
      if (storedFiles.length > 0) {
        await tx.insert(purchaseAttachments).values(
          storedFiles.map((f) => ({
            purchaseId,
            originalFilename: f.originalFilename,
            storageKey: f.storageKey,
            mimeType: f.mimeType,
            fileSizeBytes: f.sizeBytes,
            sha256Checksum: f.sha256Checksum,
            uploadedBy: req.auth!.userId,
          })),
        );
      }

      // If paid partially or fully at receive time, record payment voucher + allocation
      if (paidDec.greaterThan(0)) {
        const paymentRows = await tx
          .insert(supplierPayments)
          .values({
            voucherNo: generateDocNo("VCH"),
            supplierId: input.supplierId,
            purchaseId,
            amount: paidDec.toFixed(2),
            paymentMethod: input.paymentMethod,
            referenceNo: input.paymentReferenceNo ?? null,
            notes: `Initial payment at stock-in (${purchaseNo})`,
            status: "COMPLETED",
            paidBy: req.auth!.userId,
          })
          .returning({ id: supplierPayments.id });

        await tx.insert(supplierPaymentAllocations).values({
          supplierPaymentId: paymentRows[0]!.id,
          purchaseId,
          allocatedAmount: paidDec.toFixed(2),
        });
      }

      // Increase supplier payable by due amount
      if (dueDec.greaterThan(0)) {
        const nextPayable = dec(supplierRow.current_payable).plus(dueDec);
        await tx
          .update(suppliers)
          .set({
            currentPayable: toMoneyString(nextPayable),
            updatedAt: new Date(),
          })
          .where(eq(suppliers.id, input.supplierId));
      }

      const fullPurchase = await getPurchaseById(purchaseId, tx);
      const responseEnvelope = { success: true, data: fullPurchase };
      await completeIdempotencyInTx(tx, idem.recordId!, 201, responseEnvelope);

      return {
        statusCode: 201,
        body: responseEnvelope,
        replayed: false as const,
        fullPurchase,
      };
    });

    if (txResult.replayed) {
      for (const f of storedFiles) {
        await deletePrivateFileQuietly(f.storageKey);
      }
      return { statusCode: txResult.statusCode, body: txResult.body, replayed: true };
    }

    const fullPurchase = txResult.fullPurchase!;

    await recordAuditLog({
      actorId: req.auth!.userId,
      action: "PURCHASE_STOCK_IN_CREATED",
      entityType: "purchase",
      entityId: fullPurchase.id,
      afterState: {
        purchaseNo: fullPurchase.purchaseNo,
        supplierId: input.supplierId,
        totalAmount: fullPurchase.totalAmount,
        dueAmount: fullPurchase.dueAmount,
        itemCount: fullPurchase.items.length,
        attachmentCount: fullPurchase.attachments.length,
      },
      req,
    });

    return { statusCode: 201, body: txResult.body, replayed: false };
  } catch (err) {
    for (const f of storedFiles) {
      await deletePrivateFileQuietly(f.storageKey);
    }
    throw err;
  }
}

const MAX_ATTACHMENTS_PER_PURCHASE = 5;

export async function addAttachmentsToPurchase(
  purchaseId: string,
  files: Express.Multer.File[],
  req: Request,
) {
  if (!files || files.length === 0) {
    throw new BadRequestError("Please select at least one file to upload", "NO_FILES_UPLOADED");
  }

  const purchaseRows = await db
    .select({ id: purchases.id })
    .from(purchases)
    .where(eq(purchases.id, purchaseId))
    .limit(1);

  if (purchaseRows.length === 0) {
    throw new NotFoundError("Purchase receive not found", "PURCHASE_NOT_FOUND");
  }

  const existingCountRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(purchaseAttachments)
    .where(eq(purchaseAttachments.purchaseId, purchaseId));
  const existingCount = existingCountRows[0]?.count ?? 0;
  if (existingCount + files.length > MAX_ATTACHMENTS_PER_PURCHASE) {
    throw new BadRequestError(
      `A purchase can have at most ${MAX_ATTACHMENTS_PER_PURCHASE} attachments`,
      "TOO_MANY_ATTACHMENTS",
    );
  }

  const sanitizedFiles = await Promise.all(
    files.map((file) => validateAndSanitizeAttachment(file.buffer, file.originalname)),
  );

  const storedFiles: Array<{
    originalFilename: string;
    mimeType: string;
    storageKey: string;
    sizeBytes: number;
    sha256Checksum: string;
  }> = [];

  try {
    for (const file of sanitizedFiles) {
      const saved = await savePrivateFile("purchases", file.ext, file.buffer);
      storedFiles.push({
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        storageKey: saved.storageKey,
        sizeBytes: saved.sizeBytes,
        sha256Checksum: saved.sha256Checksum,
      });
    }

    const txResult = await db.transaction(async (tx) => {
      const claim = await claimIdempotencyInTx(tx, req);
      if (claim.cached) {
        return {
          replay: true as const,
          statusCode: claim.cached.statusCode,
          body: claim.cached.responseBody,
        };
      }

      const inserted = await tx
        .insert(purchaseAttachments)
        .values(
          storedFiles.map((f) => ({
            purchaseId,
            originalFilename: f.originalFilename,
            storageKey: f.storageKey,
            mimeType: f.mimeType,
            fileSizeBytes: f.sizeBytes,
            sha256Checksum: f.sha256Checksum,
            uploadedBy: req.auth!.userId,
          })),
        )
        .returning({
          id: purchaseAttachments.id,
          originalFilename: purchaseAttachments.originalFilename,
          mimeType: purchaseAttachments.mimeType,
          fileSizeBytes: purchaseAttachments.fileSizeBytes,
          createdAt: purchaseAttachments.createdAt,
        });

      await recordAuditLog({
        actorId: req.auth!.userId,
        action: "PURCHASE_ATTACHMENTS_ADDED",
        entityType: "purchase",
        entityId: purchaseId,
        afterState: { count: inserted.length },
        req,
      });

      const responseBody = {
        success: true,
        data: inserted,
        meta: { requestId: req.requestId },
      };
      if (claim.recordId) {
        await completeIdempotencyInTx(tx, claim.recordId, 201, responseBody);
      }
      return { replay: false as const, statusCode: 201, body: responseBody };
    });

    if (txResult.replay) {
      for (const f of storedFiles) {
        await deletePrivateFileQuietly(f.storageKey);
      }
    }

    return { statusCode: txResult.statusCode, body: txResult.body };
  } catch (err) {
    for (const f of storedFiles) {
      await deletePrivateFileQuietly(f.storageKey);
    }
    throw err;
  }
}

export async function deletePurchaseAttachment(
  purchaseId: string,
  attachmentId: string,
  req: Request,
) {
  const rows = await db
    .select()
    .from(purchaseAttachments)
    .where(
      and(
        eq(purchaseAttachments.id, attachmentId),
        eq(purchaseAttachments.purchaseId, purchaseId),
      ),
    )
    .limit(1);

  const att = rows[0];
  if (!att) {
    throw new NotFoundError("Attachment not found", "ATTACHMENT_NOT_FOUND");
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(purchaseAttachments)
      .where(
        and(
          eq(purchaseAttachments.id, attachmentId),
          eq(purchaseAttachments.purchaseId, purchaseId),
        ),
      );

    await recordAuditLog({
      actorId: req.auth!.userId,
      action: "PURCHASE_ATTACHMENT_DELETED",
      entityType: "purchase",
      entityId: purchaseId,
      beforeState: {
        attachmentId,
        originalFilename: att.originalFilename,
      },
      req,
    });
  });

  await deletePrivateFileQuietly(att.storageKey);
}

export async function getPurchaseAttachmentBinary(purchaseId: string, attachmentId: string) {
  const rows = await db
    .select()
    .from(purchaseAttachments)
    .where(
      and(
        eq(purchaseAttachments.id, attachmentId),
        eq(purchaseAttachments.purchaseId, purchaseId),
      ),
    )
    .limit(1);

  const att = rows[0];
  if (!att) {
    throw new NotFoundError("Attachment not found", "ATTACHMENT_NOT_FOUND");
  }

  const buffer = await readPrivateFile(att.storageKey);
  return {
    originalFilename: att.originalFilename,
    mimeType: att.mimeType,
    buffer,
  };
}

export async function voidPurchaseReceive(
  purchaseId: string,
  input: VoidPurchaseInput,
  req: Request,
) {
  await db.transaction(async (tx) => {
    const pRes = await tx.execute(
      sql`SELECT * FROM purchases WHERE id = ${purchaseId} FOR UPDATE`,
    );
    const purchase = pRes.rows[0] as
      | {
          id: string;
          purchase_no: string;
          supplier_id: string;
          paid_amount: string;
          due_amount: string;
          status: string;
        }
      | undefined;

    if (!purchase) {
      throw new NotFoundError("Purchase receive not found", "PURCHASE_NOT_FOUND");
    }

    if (purchase.status === "VOIDED") {
      throw new ConflictError("Purchase receive is already voided", "ALREADY_VOIDED");
    }

    if (dec(purchase.paid_amount).greaterThan(0)) {
      throw new ConflictError(
        "Void linked supplier payment voucher(s) before voiding this receive",
        "HAS_SETTLED_PAYMENTS",
      );
    }

    const items = await tx
      .select()
      .from(purchaseItems)
      .where(eq(purchaseItems.purchaseId, purchaseId));

    const uniqueProductIds = Array.from(new Set(items.map((i) => i.productId))).sort();
    const lockedProductsRes =
      uniqueProductIds.length > 0
        ? await tx.execute(
            sql`SELECT id, name, current_stock, weighted_avg_cost FROM products WHERE id IN (${sql.join(
              uniqueProductIds.map((id) => sql`${id}`),
              sql`, `,
            )}) ORDER BY id FOR UPDATE`,
          )
        : { rows: [] };

    const stockMap = new Map<string, ReturnType<typeof dec>>();
    const avgCostMap = new Map<string, ReturnType<typeof dec>>();
    for (const row of lockedProductsRes.rows as Array<{
      id: string;
      current_stock: string;
      weighted_avg_cost: string;
    }>) {
      stockMap.set(row.id, dec(row.current_stock));
      avgCostMap.set(row.id, dec(row.weighted_avg_cost));
    }

    const stockMovementValues: Array<typeof stockMovements.$inferInsert> = [];

    for (const item of items) {
      const current = stockMap.get(item.productId) ?? dec(0);
      const currentAvg = avgCostMap.get(item.productId) ?? dec(0);
      const qty = dec(item.qty);
      if (current.lessThan(qty)) {
        throw new ConflictError(
          "Cannot void receive because some received stock has already been sold",
          "INSUFFICIENT_STOCK_TO_VOID",
        );
      }
      const nextStock = current.minus(qty);
      const prevTotalValue = current.mul(currentAvg);
      const voidedValue = qty.mul(dec(item.unitCost));
      const nextTotalValue = prevTotalValue.minus(voidedValue);
      const nextAvgCost =
        nextStock.greaterThan(0) && nextTotalValue.greaterThan(0)
          ? nextTotalValue.div(nextStock).toDecimalPlaces(2)
          : dec(0);

      stockMap.set(item.productId, nextStock);
      avgCostMap.set(item.productId, nextAvgCost);

      await tx
        .update(products)
        .set({
          currentStock: toQtyString(nextStock),
          weightedAvgCost: toMoneyString(nextAvgCost),
          updatedAt: new Date(),
        })
        .where(eq(products.id, item.productId));

      stockMovementValues.push({
        productId: item.productId,
        movementType: "PURCHASE_VOID_OUT",
        qtyDelta: toQtyString(qty.negated()),
        balanceAfter: toQtyString(nextStock),
        unitCost: item.unitCost,
        referenceType: "PURCHASE",
        referenceId: purchaseId,
        notes: `Voided receive ${purchase.purchase_no}: ${input.reason}`,
        createdBy: req.auth!.userId,
      });
    }

    if (stockMovementValues.length > 0) {
      await tx.insert(stockMovements).values(stockMovementValues);
    }

    const supRes = await tx.execute(
      sql`SELECT current_payable FROM suppliers WHERE id = ${purchase.supplier_id} FOR UPDATE`,
    );
    const supplierRow = supRes.rows[0] as { current_payable: string };
    const nextPayable = dec(supplierRow.current_payable).minus(dec(purchase.due_amount));
    await tx
      .update(suppliers)
      .set({
        currentPayable: toMoneyString(nextPayable.lessThan(0) ? 0 : nextPayable),
        updatedAt: new Date(),
      })
      .where(eq(suppliers.id, purchase.supplier_id));

    await tx
      .update(purchases)
      .set({
        status: "VOIDED",
        voidedAt: new Date(),
        voidedBy: req.auth!.userId,
        voidReason: input.reason,
        updatedAt: new Date(),
      })
      .where(eq(purchases.id, purchaseId));

    // If an erroneous latest receive was voided, restore latest purchase cost & prices from most recent remaining COMPLETED receive
    for (const productId of uniqueProductIds) {
      const prevRows = await tx
        .select({
          unitCost: purchaseItems.unitCost,
          suggestedSinglePrice: purchaseItems.suggestedSinglePrice,
          suggestedBulkPrice: purchaseItems.suggestedBulkPrice,
        })
        .from(purchaseItems)
        .innerJoin(purchases, eq(purchaseItems.purchaseId, purchases.id))
        .where(and(eq(purchaseItems.productId, productId), eq(purchases.status, "COMPLETED")))
        .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt))
        .limit(1);

      const prev = prevRows[0];
      if (prev) {
        await tx
          .update(products)
          .set({
            latestPurchaseCost: prev.unitCost,
            ...(prev.suggestedSinglePrice !== null
              ? { suggestedSinglePrice: prev.suggestedSinglePrice }
              : {}),
            ...(prev.suggestedBulkPrice !== null
              ? { suggestedBulkPrice: prev.suggestedBulkPrice }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(products.id, productId));
      }
    }
  });

  await recordAuditLog({
    actorId: req.auth!.userId,
    action: "PURCHASE_VOIDED",
    entityType: "purchase",
    entityId: purchaseId,
    severity: "WARN",
    metadata: { reason: input.reason },
    req,
  });

  return getPurchaseById(purchaseId);
}
