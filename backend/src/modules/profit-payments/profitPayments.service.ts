import crypto from "node:crypto";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { env } from "../../config/env.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../common/errors/AppError.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import {
  products,
  profitPaymentAllocations,
  profitPaymentAttachments,
  profitPayments,
  purchaseItems,
  purchases,
  suppliers,
  users,
} from "../../db/schema/index.js";
import { validateAndSanitizeAttachment } from "../../infrastructure/media/fileSanitizer.js";
import {
  deletePrivateFileQuietly,
  readPrivateFile,
  savePrivateFile,
} from "../../infrastructure/storage/localStorage.provider.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateProfitPaymentInput,
  ListPayableProfitReceivesQuery,
  ListProfitPaymentsQuery,
  VoidProfitPaymentInput,
} from "./profitPayments.schema.js";

function generateProfitVoucherNo(): string {
  const datePart = new Date(Date.now() + 6 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PP-${datePart}-${suffix}`;
}

export async function listPayableProfitReceives(query: ListPayableProfitReceivesQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 25;
  const offset = (page - 1) * limit;

  const conds = [eq(purchases.status, "COMPLETED")];
  if (query.supplierId) conds.push(eq(purchases.supplierId, query.supplierId));
  if (query.search) {
    const q = `%${query.search}%`;
    conds.push(
      or(
        ilike(purchases.purchaseNo, q),
        ilike(purchases.challanNo, q),
        ilike(purchases.gatepassNo, q),
        ilike(purchases.supplierInvoiceNo, q),
        ilike(suppliers.name, q),
      )!,
    );
  }

  const whereClause = and(...conds);

  const [countRes, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .where(whereClause),
    db
      .select({
        id: purchases.id,
        purchaseNo: purchases.purchaseNo,
        purchaseDate: purchases.purchaseDate,
        supplierId: purchases.supplierId,
        supplierName: suppliers.name,
        supplierCompany: suppliers.companyName,
        supplierInvoiceNo: purchases.supplierInvoiceNo,
        challanNo: purchases.challanNo,
        challanDate: purchases.challanDate,
        gatepassNo: purchases.gatepassNo,
        gatepassDate: purchases.gatepassDate,
        totalAmount: purchases.totalAmount,
        otherCostAmount: purchases.otherCostAmount,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .where(whereClause)
      .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt))
      .limit(limit)
      .offset(offset),
  ]);

  const purchaseIds = rows.map((r) => r.id);

  const [itemRows, paidRows] =
    purchaseIds.length > 0
      ? await Promise.all([
          db
            .select({
              purchaseId: purchaseItems.purchaseId,
              qty: purchaseItems.qty,
              suggestedSinglePrice: purchaseItems.suggestedSinglePrice,
              productSinglePrice: products.suggestedSinglePrice,
            })
            .from(purchaseItems)
            .innerJoin(products, eq(purchaseItems.productId, products.id))
            .where(inArray(purchaseItems.purchaseId, purchaseIds)),
          db
            .select({
              purchaseId: profitPaymentAllocations.purchaseId,
              paidAmount: sql<string>`COALESCE(SUM(${profitPaymentAllocations.allocatedAmount}), 0)::text`,
            })
            .from(profitPaymentAllocations)
            .innerJoin(
              profitPayments,
              eq(profitPaymentAllocations.profitPaymentId, profitPayments.id),
            )
            .where(
              and(
                inArray(profitPaymentAllocations.purchaseId, purchaseIds),
                eq(profitPayments.status, "COMPLETED"),
              ),
            )
            .groupBy(profitPaymentAllocations.purchaseId),
        ])
      : [[], []];

  const saleValueByPurchase = new Map<string, ReturnType<typeof dec>>();
  const itemCountByPurchase = new Map<string, number>();
  for (const it of itemRows) {
    const prev = saleValueByPurchase.get(it.purchaseId) ?? dec(0);
    const unitSale = dec(it.suggestedSinglePrice ?? it.productSinglePrice);
    saleValueByPurchase.set(it.purchaseId, prev.plus(dec(it.qty).mul(unitSale)));
    itemCountByPurchase.set(it.purchaseId, (itemCountByPurchase.get(it.purchaseId) ?? 0) + 1);
  }

  const paidByPurchase = new Map<string, ReturnType<typeof dec>>();
  for (const pr of paidRows) {
    paidByPurchase.set(pr.purchaseId, dec(pr.paidAmount));
  }

  const enriched = rows
    .map((r) => {
      const landedCostDec = dec(r.totalAmount).plus(dec(r.otherCostAmount ?? 0));
      const expectedSaleDec = saleValueByPurchase.get(r.id) ?? dec(0);
      const totalProfitDec = expectedSaleDec.minus(landedCostDec);
      const paidProfitDec = paidByPurchase.get(r.id) ?? dec(0);
      const remainingProfitDec = totalProfitDec.minus(paidProfitDec);
      const clampedRemaining = remainingProfitDec.greaterThan(0) ? remainingProfitDec : dec(0);

      return {
        ...r,
        itemCount: itemCountByPurchase.get(r.id) ?? 0,
        landedCost: toMoneyString(landedCostDec),
        expectedSaleValue: toMoneyString(expectedSaleDec),
        totalProfit: toMoneyString(totalProfitDec),
        paidProfit: toMoneyString(paidProfitDec),
        remainingProfit: toMoneyString(clampedRemaining),
      };
    })
    .filter((r) => (query.onlyUnpaid ? Number(r.remainingProfit) > 0 : true));

  return {
    items: enriched,
    meta: buildPaginationMeta(page, limit, countRes[0]?.count ?? 0),
  };
}

export async function listProfitPayments(query: ListProfitPaymentsQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 25;
  const offset = (page - 1) * limit;

  const conds = [];
  if (query.supplierId) conds.push(eq(profitPayments.supplierId, query.supplierId));
  if (query.paymentMethod) conds.push(eq(profitPayments.paymentMethod, query.paymentMethod));
  if (query.status) conds.push(eq(profitPayments.status, query.status));
  if (query.from) conds.push(gte(profitPayments.paymentDate, query.from));
  if (query.to) conds.push(lte(profitPayments.paymentDate, query.to));
  if (query.search) {
    const q = `%${query.search}%`;
    conds.push(
      or(
        ilike(profitPayments.voucherNo, q),
        ilike(profitPayments.referenceNo, q),
        ilike(suppliers.name, q),
      )!,
    );
  }

  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const [countRes, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(profitPayments)
      .leftJoin(suppliers, eq(profitPayments.supplierId, suppliers.id))
      .where(whereClause),
    db
      .select({
        id: profitPayments.id,
        voucherNo: profitPayments.voucherNo,
        paymentDate: profitPayments.paymentDate,
        supplierId: profitPayments.supplierId,
        supplierName: suppliers.name,
        amount: profitPayments.amount,
        paymentMethod: profitPayments.paymentMethod,
        referenceNo: profitPayments.referenceNo,
        status: profitPayments.status,
        paidByName: users.name,
        createdAt: profitPayments.createdAt,
        allocationCount: sql<number>`(SELECT count(*)::int FROM profit_payment_allocations ppa WHERE ppa.profit_payment_id = ${profitPayments.id})`,
        attachmentCount: sql<number>`(SELECT count(*)::int FROM profit_payment_attachments pat WHERE pat.profit_payment_id = ${profitPayments.id})`,
      })
      .from(profitPayments)
      .leftJoin(suppliers, eq(profitPayments.supplierId, suppliers.id))
      .innerJoin(users, eq(profitPayments.paidBy, users.id))
      .where(whereClause)
      .orderBy(desc(profitPayments.paymentDate), desc(profitPayments.createdAt))
      .limit(limit)
      .offset(offset),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(page, limit, countRes[0]?.count ?? 0),
  };
}

export async function createProfitPayment(
  input: CreateProfitPaymentInput,
  actorUserId: string,
  req: Request,
) {
  const purchaseIds = input.allocations.map((a) => a.purchaseId);

  const selectedPurchases = await db
    .select({
      id: purchases.id,
      purchaseNo: purchases.purchaseNo,
      supplierId: purchases.supplierId,
      status: purchases.status,
    })
    .from(purchases)
    .where(inArray(purchases.id, purchaseIds));

  if (selectedPurchases.length !== purchaseIds.length) {
    throw new NotFoundError("One or more selected challans/receives were not found");
  }

  const voided = selectedPurchases.find((p) => p.status === "VOIDED");
  if (voided) {
    throw new BadRequestError(
      `Cannot pay profit for voided receive ${voided.purchaseNo}`,
      "VOIDED_PURCHASE_SELECTED",
    );
  }

  const totalAmountDec = input.allocations.reduce(
    (acc, a) => acc.plus(dec(a.amount)),
    dec(0),
  );

  const supplierIds = new Set(selectedPurchases.map((p) => p.supplierId));
  const singleSupplierId = supplierIds.size === 1 ? selectedPurchases[0]!.supplierId : null;
  const voucherNo = generateProfitVoucherNo();

  const created = await db.transaction(async (tx) => {
    const [payment] = await tx
      .insert(profitPayments)
      .values({
        voucherNo,
        supplierId: singleSupplierId,
        paymentDate: input.paymentDate,
        amount: toMoneyString(totalAmountDec),
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo?.trim() || null,
        notes: input.notes?.trim() || null,
        status: "COMPLETED",
        paidBy: actorUserId,
      })
      .returning();

    await tx.insert(profitPaymentAllocations).values(
      input.allocations.map((a) => ({
        profitPaymentId: payment!.id,
        purchaseId: a.purchaseId,
        allocatedAmount: toMoneyString(dec(a.amount)),
      })),
    );

    return payment!;
  });

  await recordAuditLog({
    actorId: actorUserId,
    action: "PROFIT_PAYMENT_CREATED",
    entityType: "profit_payment",
    entityId: created.id,
    afterState: {
      voucherNo: created.voucherNo,
      amount: created.amount,
      paymentMethod: created.paymentMethod,
      challanCount: input.allocations.length,
    },
    req,
  });

  return getProfitPaymentById(created.id);
}

export async function getProfitPaymentById(paymentId: string) {
  const headerRows = await db
    .select({
      id: profitPayments.id,
      voucherNo: profitPayments.voucherNo,
      paymentDate: profitPayments.paymentDate,
      supplierId: profitPayments.supplierId,
      supplierName: suppliers.name,
      supplierCompany: suppliers.companyName,
      amount: profitPayments.amount,
      paymentMethod: profitPayments.paymentMethod,
      referenceNo: profitPayments.referenceNo,
      notes: profitPayments.notes,
      status: profitPayments.status,
      voidReason: profitPayments.voidReason,
      voidedAt: profitPayments.voidedAt,
      paidByName: users.name,
      createdAt: profitPayments.createdAt,
    })
    .from(profitPayments)
    .leftJoin(suppliers, eq(profitPayments.supplierId, suppliers.id))
    .innerJoin(users, eq(profitPayments.paidBy, users.id))
    .where(eq(profitPayments.id, paymentId))
    .limit(1);

  const payment = headerRows[0];
  if (!payment) {
    throw new NotFoundError("Profit payment voucher not found", "PROFIT_PAYMENT_NOT_FOUND");
  }

  const [allocations, attachments] = await Promise.all([
    db
      .select({
        id: profitPaymentAllocations.id,
        purchaseId: purchases.id,
        purchaseNo: purchases.purchaseNo,
        purchaseDate: purchases.purchaseDate,
        challanNo: purchases.challanNo,
        challanDate: purchases.challanDate,
        supplierName: suppliers.name,
        allocatedAmount: profitPaymentAllocations.allocatedAmount,
      })
      .from(profitPaymentAllocations)
      .innerJoin(purchases, eq(profitPaymentAllocations.purchaseId, purchases.id))
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .where(eq(profitPaymentAllocations.profitPaymentId, paymentId))
      .orderBy(asc(purchases.purchaseDate)),
    db
      .select({
        id: profitPaymentAttachments.id,
        originalFilename: profitPaymentAttachments.originalFilename,
        mimeType: profitPaymentAttachments.mimeType,
        fileSizeBytes: profitPaymentAttachments.fileSizeBytes,
        createdAt: profitPaymentAttachments.createdAt,
      })
      .from(profitPaymentAttachments)
      .where(eq(profitPaymentAttachments.profitPaymentId, paymentId))
      .orderBy(asc(profitPaymentAttachments.createdAt)),
  ]);

  return {
    ...payment,
    allocations,
    attachments,
  };
}

export async function voidProfitPayment(
  paymentId: string,
  input: VoidProfitPaymentInput,
  actorUserId: string,
  req: Request,
) {
  const existingRows = await db
    .select()
    .from(profitPayments)
    .where(eq(profitPayments.id, paymentId))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError("Profit payment voucher not found", "PROFIT_PAYMENT_NOT_FOUND");
  }
  if (existing.status === "VOIDED") {
    throw new ConflictError("Profit payment voucher is already voided", "PROFIT_PAYMENT_VOIDED");
  }

  await db
    .update(profitPayments)
    .set({
      status: "VOIDED",
      voidReason: input.reason,
      voidedBy: actorUserId,
      voidedAt: new Date(),
    })
    .where(eq(profitPayments.id, paymentId));

  await recordAuditLog({
    actorId: actorUserId,
    action: "PROFIT_PAYMENT_VOIDED",
    entityType: "profit_payment",
    entityId: paymentId,
    beforeState: { status: existing.status },
    afterState: { status: "VOIDED", voidReason: input.reason },
    req,
  });

  return getProfitPaymentById(paymentId);
}

export async function addProfitPaymentAttachments(
  paymentId: string,
  files: Express.Multer.File[],
  req: Request,
) {
  if (!files || files.length === 0) {
    throw new BadRequestError("Please select at least one file to upload", "NO_FILES_UPLOADED");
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
      const saved = await savePrivateFile("profit-payments", file.ext, file.buffer);
      storedFiles.push({
        originalFilename: file.originalFilename,
        mimeType: file.mimeType,
        storageKey: saved.storageKey,
        sizeBytes: saved.sizeBytes,
        sha256Checksum: saved.sha256Checksum,
      });
    }

    const inserted = await db.transaction(async (tx) => {
      const lockedPayment = await tx.execute(
        sql`SELECT id FROM profit_payments WHERE id = ${paymentId} FOR UPDATE`,
      );
      if (lockedPayment.rows.length === 0) {
        throw new NotFoundError("Profit payment voucher not found", "PROFIT_PAYMENT_NOT_FOUND");
      }

      const existingCountRows = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(profitPaymentAttachments)
        .where(eq(profitPaymentAttachments.profitPaymentId, paymentId));
      const existingCount = existingCountRows[0]?.count ?? 0;
      if (existingCount + files.length > env.MAX_ATTACHMENTS_PER_PURCHASE) {
        throw new BadRequestError(
          `A profit payment voucher can have at most ${env.MAX_ATTACHMENTS_PER_PURCHASE} attachments`,
          "TOO_MANY_ATTACHMENTS",
        );
      }

      return tx
        .insert(profitPaymentAttachments)
        .values(
          storedFiles.map((f) => ({
            profitPaymentId: paymentId,
            originalFilename: f.originalFilename,
            storageKey: f.storageKey,
            mimeType: f.mimeType,
            fileSizeBytes: f.sizeBytes,
            sha256Checksum: f.sha256Checksum,
            uploadedBy: req.auth!.userId,
          })),
        )
        .returning({
          id: profitPaymentAttachments.id,
          originalFilename: profitPaymentAttachments.originalFilename,
          mimeType: profitPaymentAttachments.mimeType,
          fileSizeBytes: profitPaymentAttachments.fileSizeBytes,
          createdAt: profitPaymentAttachments.createdAt,
        });
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      action: "PROFIT_PAYMENT_ATTACHMENTS_ADDED",
      entityType: "profit_payment",
      entityId: paymentId,
      metadata: { count: inserted.length },
      req,
    });

    return inserted;
  } catch (err) {
    await Promise.all(storedFiles.map((f) => deletePrivateFileQuietly(f.storageKey)));
    throw err;
  }
}

export async function getProfitPaymentAttachmentFile(paymentId: string, attachmentId: string) {
  const rows = await db
    .select()
    .from(profitPaymentAttachments)
    .where(
      and(
        eq(profitPaymentAttachments.id, attachmentId),
        eq(profitPaymentAttachments.profitPaymentId, paymentId),
      ),
    )
    .limit(1);

  const attachment = rows[0];
  if (!attachment) {
    throw new NotFoundError("Profit payment attachment not found", "ATTACHMENT_NOT_FOUND");
  }

  const buffer = await readPrivateFile(attachment.storageKey);
  return {
    buffer,
    mimeType: attachment.mimeType,
    originalFilename: attachment.originalFilename,
  };
}
