import crypto from "node:crypto";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../common/errors/AppError.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import {
  billSubmissionPurchases,
  billSubmissions,
  products,
  purchaseAttachments,
  purchaseItems,
  purchases,
  suppliers,
  users,
} from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateBillSubmissionInput,
  ListBillSubmissionsQuery,
  UpdateBillSubmissionStatusInput,
  VoidBillSubmissionInput,
} from "./billSubmissions.schema.js";

function generateSubmissionNo(): string {
  const datePart = new Date(Date.now() + 6 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `BS-${datePart}-${rand}`;
}

export async function listBillSubmissions(query: ListBillSubmissionsQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 25;
  const offset = (page - 1) * limit;

  const conds = [];
  if (query.supplierId) conds.push(eq(billSubmissions.supplierId, query.supplierId));
  if (query.status) conds.push(eq(billSubmissions.status, query.status));
  if (query.from) conds.push(gte(billSubmissions.submissionDate, query.from));
  if (query.to) conds.push(lte(billSubmissions.submissionDate, query.to));
  if (query.search) {
    const q = `%${query.search}%`;
    conds.push(
      or(
        ilike(billSubmissions.submissionNo, q),
        ilike(billSubmissions.title, q),
        ilike(suppliers.name, q),
      )!,
    );
  }

  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const [countRes, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(billSubmissions)
      .leftJoin(suppliers, eq(billSubmissions.supplierId, suppliers.id))
      .where(whereClause),
    db
      .select({
        id: billSubmissions.id,
        submissionNo: billSubmissions.submissionNo,
        submissionDate: billSubmissions.submissionDate,
        title: billSubmissions.title,
        supplierId: billSubmissions.supplierId,
        supplierName: suppliers.name,
        totalPurchaseCost: billSubmissions.totalPurchaseCost,
        totalOtherCost: billSubmissions.totalOtherCost,
        totalLandedCost: billSubmissions.totalLandedCost,
        expectedSingleSaleValue: billSubmissions.expectedSingleSaleValue,
        expectedBulkSaleValue: billSubmissions.expectedBulkSaleValue,
        estimatedProfit: billSubmissions.estimatedProfit,
        status: billSubmissions.status,
        createdByName: users.name,
        createdAt: billSubmissions.createdAt,
        receiveCount: sql<number>`(SELECT count(*)::int FROM bill_submission_purchases bsp WHERE bsp.bill_submission_id = ${billSubmissions.id})`,
        attachmentCount: sql<number>`(SELECT count(*)::int FROM purchase_attachments pa INNER JOIN bill_submission_purchases bsp ON pa.purchase_id = bsp.purchase_id WHERE bsp.bill_submission_id = ${billSubmissions.id})`,
      })
      .from(billSubmissions)
      .leftJoin(suppliers, eq(billSubmissions.supplierId, suppliers.id))
      .innerJoin(users, eq(billSubmissions.createdBy, users.id))
      .where(whereClause)
      .orderBy(desc(billSubmissions.submissionDate), desc(billSubmissions.createdAt))
      .limit(limit)
      .offset(offset),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(page, limit, countRes[0]?.count ?? 0),
  };
}

export async function createBillSubmission(
  input: CreateBillSubmissionInput,
  actorUserId: string,
  req: Request,
) {
  const uniqueIds = Array.from(new Set(input.purchaseIds));

  const selectedPurchases = await db
    .select({
      id: purchases.id,
      purchaseNo: purchases.purchaseNo,
      supplierId: purchases.supplierId,
      supplierName: suppliers.name,
      totalAmount: purchases.totalAmount,
      otherCostAmount: purchases.otherCostAmount,
      status: purchases.status,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .where(inArray(purchases.id, uniqueIds));

  if (selectedPurchases.length !== uniqueIds.length) {
    throw new NotFoundError("One or more selected stock-in receives were not found");
  }

  const voided = selectedPurchases.find((p) => p.status === "VOIDED");
  if (voided) {
    throw new BadRequestError(
      `Cannot include voided receive ${voided.purchaseNo} in a bill submission`,
      "VOIDED_PURCHASE_SELECTED",
    );
  }

  const itemRows = await db
    .select({
      qty: purchaseItems.qty,
      suggestedSinglePrice: purchaseItems.suggestedSinglePrice,
      suggestedBulkPrice: purchaseItems.suggestedBulkPrice,
      productSinglePrice: products.suggestedSinglePrice,
      productBulkPrice: products.suggestedBulkPrice,
    })
    .from(purchaseItems)
    .innerJoin(products, eq(purchaseItems.productId, products.id))
    .where(inArray(purchaseItems.purchaseId, uniqueIds));

  const totalPurchaseCostDec = selectedPurchases.reduce(
    (acc, p) => acc.plus(dec(p.totalAmount)),
    dec(0),
  );
  const totalOtherCostDec = selectedPurchases.reduce(
    (acc, p) => acc.plus(dec(p.otherCostAmount)),
    dec(0),
  );
  const totalLandedCostDec = totalPurchaseCostDec.plus(totalOtherCostDec);

  let expectedSingleDec = dec(0);
  let expectedBulkDec = dec(0);
  for (const item of itemRows) {
    const qtyDec = dec(item.qty);
    const singlePrice = dec(item.suggestedSinglePrice ?? item.productSinglePrice);
    const bulkPrice = dec(item.suggestedBulkPrice ?? item.productBulkPrice);
    expectedSingleDec = expectedSingleDec.plus(qtyDec.mul(singlePrice));
    expectedBulkDec = expectedBulkDec.plus(qtyDec.mul(bulkPrice));
  }

  const estimatedProfitDec = expectedSingleDec.minus(totalLandedCostDec);

  const supplierIds = new Set(selectedPurchases.map((p) => p.supplierId));
  const singleSupplierId = supplierIds.size === 1 ? selectedPurchases[0]!.supplierId : null;
  const defaultTitle =
    supplierIds.size === 1
      ? `${selectedPurchases[0]!.supplierName} — ${selectedPurchases.length} Receive(s)`
      : `Combined Bill (${selectedPurchases.length} Receives · ${supplierIds.size} Suppliers)`;

  const submissionNo = generateSubmissionNo();

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(billSubmissions)
      .values({
        submissionNo,
        submissionDate: input.submissionDate,
        title: input.title?.trim() || defaultTitle,
        supplierId: singleSupplierId,
        totalPurchaseCost: toMoneyString(totalPurchaseCostDec),
        totalOtherCost: toMoneyString(totalOtherCostDec),
        totalLandedCost: toMoneyString(totalLandedCostDec),
        expectedSingleSaleValue: toMoneyString(expectedSingleDec),
        expectedBulkSaleValue: toMoneyString(expectedBulkDec),
        estimatedProfit: toMoneyString(estimatedProfitDec),
        notes: input.notes?.trim() || null,
        status: "SUBMITTED",
        createdBy: actorUserId,
      })
      .returning();

    await tx.insert(billSubmissionPurchases).values(
      uniqueIds.map((purchaseId) => ({
        billSubmissionId: row!.id,
        purchaseId,
      })),
    );

    return row!;
  });

  await recordAuditLog({
    actorId: actorUserId,
    action: "BILL_SUBMISSION_CREATED",
    entityType: "bill_submission",
    entityId: created.id,
    afterState: {
      submissionNo: created.submissionNo,
      purchaseCount: uniqueIds.length,
      totalLandedCost: created.totalLandedCost,
      estimatedProfit: created.estimatedProfit,
    },
    req,
  });

  return getBillSubmissionById(created.id);
}

export async function getBillSubmissionById(submissionId: string) {
  const headerRows = await db
    .select({
      id: billSubmissions.id,
      submissionNo: billSubmissions.submissionNo,
      submissionDate: billSubmissions.submissionDate,
      title: billSubmissions.title,
      supplierId: billSubmissions.supplierId,
      supplierName: suppliers.name,
      supplierCompany: suppliers.companyName,
      supplierPhone: suppliers.phone,
      totalPurchaseCost: billSubmissions.totalPurchaseCost,
      totalOtherCost: billSubmissions.totalOtherCost,
      totalLandedCost: billSubmissions.totalLandedCost,
      expectedSingleSaleValue: billSubmissions.expectedSingleSaleValue,
      expectedBulkSaleValue: billSubmissions.expectedBulkSaleValue,
      estimatedProfit: billSubmissions.estimatedProfit,
      notes: billSubmissions.notes,
      status: billSubmissions.status,
      voidReason: billSubmissions.voidReason,
      voidedAt: billSubmissions.voidedAt,
      createdByName: users.name,
      createdAt: billSubmissions.createdAt,
    })
    .from(billSubmissions)
    .leftJoin(suppliers, eq(billSubmissions.supplierId, suppliers.id))
    .innerJoin(users, eq(billSubmissions.createdBy, users.id))
    .where(eq(billSubmissions.id, submissionId))
    .limit(1);

  const submission = headerRows[0];
  if (!submission) {
    throw new NotFoundError("Bill submission not found", "BILL_SUBMISSION_NOT_FOUND");
  }

  const linkedPurchases = await db
    .select({
      id: purchases.id,
      purchaseNo: purchases.purchaseNo,
      purchaseDate: purchases.purchaseDate,
      supplierId: purchases.supplierId,
      supplierName: suppliers.name,
      supplierInvoiceNo: purchases.supplierInvoiceNo,
      challanNo: purchases.challanNo,
      challanDate: purchases.challanDate,
      gatepassNo: purchases.gatepassNo,
      gatepassDate: purchases.gatepassDate,
      totalAmount: purchases.totalAmount,
      otherCostAmount: purchases.otherCostAmount,
      paidAmount: purchases.paidAmount,
      dueAmount: purchases.dueAmount,
      paymentStatus: purchases.paymentStatus,
    })
    .from(billSubmissionPurchases)
    .innerJoin(purchases, eq(billSubmissionPurchases.purchaseId, purchases.id))
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .where(eq(billSubmissionPurchases.billSubmissionId, submissionId))
    .orderBy(asc(purchases.purchaseDate), asc(purchases.createdAt));

  const purchaseIds = linkedPurchases.map((p) => p.id);

  const [rawItems, attachments] =
    purchaseIds.length > 0
      ? await Promise.all([
          db
            .select({
              id: purchaseItems.id,
              purchaseId: purchaseItems.purchaseId,
              purchaseNo: purchases.purchaseNo,
              purchaseDate: purchases.purchaseDate,
              supplierName: suppliers.name,
              supplierInvoiceNo: purchases.supplierInvoiceNo,
              challanNo: purchases.challanNo,
              challanDate: purchases.challanDate,
              gatepassNo: purchases.gatepassNo,
              gatepassDate: purchases.gatepassDate,
              productId: purchaseItems.productId,
              productName: products.name,
              productSku: products.sku,
              unitLabel: products.unitLabel,
              qty: purchaseItems.qty,
              unitCost: purchaseItems.unitCost,
              lineTotal: purchaseItems.lineTotal,
              suggestedSinglePrice: purchaseItems.suggestedSinglePrice,
              suggestedBulkPrice: purchaseItems.suggestedBulkPrice,
              productSinglePrice: products.suggestedSinglePrice,
              productBulkPrice: products.suggestedBulkPrice,
            })
            .from(purchaseItems)
            .innerJoin(purchases, eq(purchaseItems.purchaseId, purchases.id))
            .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
            .innerJoin(products, eq(purchaseItems.productId, products.id))
            .where(inArray(purchaseItems.purchaseId, purchaseIds))
            .orderBy(asc(purchases.purchaseDate), asc(products.name)),
          db
            .select({
              id: purchaseAttachments.id,
              purchaseId: purchaseAttachments.purchaseId,
              purchaseNo: purchases.purchaseNo,
              purchaseDate: purchases.purchaseDate,
              supplierName: suppliers.name,
              supplierInvoiceNo: purchases.supplierInvoiceNo,
              challanNo: purchases.challanNo,
              challanDate: purchases.challanDate,
              gatepassNo: purchases.gatepassNo,
              gatepassDate: purchases.gatepassDate,
              originalFilename: purchaseAttachments.originalFilename,
              mimeType: purchaseAttachments.mimeType,
              fileSizeBytes: purchaseAttachments.fileSizeBytes,
              createdAt: purchaseAttachments.createdAt,
            })
            .from(purchaseAttachments)
            .innerJoin(purchases, eq(purchaseAttachments.purchaseId, purchases.id))
            .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
            .where(inArray(purchaseAttachments.purchaseId, purchaseIds))
            .orderBy(asc(purchases.purchaseDate), asc(purchaseAttachments.createdAt)),
        ])
      : [[], []];

  const items = rawItems.map((it) => {
    const qtyDec = dec(it.qty);
    const singlePriceDec = dec(it.suggestedSinglePrice ?? it.productSinglePrice);
    const bulkPriceDec = dec(it.suggestedBulkPrice ?? it.productBulkPrice);
    const purchaseDec = dec(it.lineTotal);
    const singleTotalDec = qtyDec.mul(singlePriceDec);
    const bulkTotalDec = qtyDec.mul(bulkPriceDec);
    const estProfitDec = singleTotalDec.minus(purchaseDec);

    return {
      id: it.id,
      purchaseId: it.purchaseId,
      purchaseNo: it.purchaseNo,
      purchaseDate: it.purchaseDate,
      supplierName: it.supplierName,
      supplierInvoiceNo: it.supplierInvoiceNo,
      challanNo: it.challanNo,
      challanDate: it.challanDate,
      gatepassNo: it.gatepassNo,
      gatepassDate: it.gatepassDate,
      productId: it.productId,
      productName: it.productName,
      productSku: it.productSku,
      unitLabel: it.unitLabel,
      qty: it.qty,
      unitCost: it.unitCost,
      lineTotal: it.lineTotal,
      singleSalePrice: toMoneyString(singlePriceDec),
      bulkSalePrice: toMoneyString(bulkPriceDec),
      expectedSingleTotal: toMoneyString(singleTotalDec),
      expectedBulkTotal: toMoneyString(bulkTotalDec),
      estimatedProfit: toMoneyString(estProfitDec),
    };
  });

  return {
    ...submission,
    purchases: linkedPurchases,
    items,
    attachments,
  };
}

export async function updateBillSubmissionStatus(
  submissionId: string,
  input: UpdateBillSubmissionStatusInput,
  actorUserId: string,
  req: Request,
) {
  const existingRows = await db
    .select()
    .from(billSubmissions)
    .where(eq(billSubmissions.id, submissionId))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError("Bill submission not found", "BILL_SUBMISSION_NOT_FOUND");
  }
  if (existing.status === "VOIDED") {
    throw new ConflictError("Cannot update a voided bill submission", "BILL_SUBMISSION_VOIDED");
  }

  const [updated] = await db
    .update(billSubmissions)
    .set({
      status: input.status,
      updatedAt: new Date(),
    })
    .where(eq(billSubmissions.id, submissionId))
    .returning();

  await recordAuditLog({
    actorId: actorUserId,
    action: "BILL_SUBMISSION_STATUS_UPDATED",
    entityType: "bill_submission",
    entityId: submissionId,
    beforeState: { status: existing.status },
    afterState: { status: updated!.status },
    req,
  });

  return updated!;
}

export async function voidBillSubmission(
  submissionId: string,
  input: VoidBillSubmissionInput,
  actorUserId: string,
  req: Request,
) {
  const existingRows = await db
    .select()
    .from(billSubmissions)
    .where(eq(billSubmissions.id, submissionId))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError("Bill submission not found", "BILL_SUBMISSION_NOT_FOUND");
  }
  if (existing.status === "VOIDED") {
    throw new ConflictError("Bill submission is already voided", "BILL_SUBMISSION_ALREADY_VOIDED");
  }

  const [updated] = await db
    .update(billSubmissions)
    .set({
      status: "VOIDED",
      voidReason: input.reason,
      voidedBy: actorUserId,
      voidedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(billSubmissions.id, submissionId))
    .returning();

  await recordAuditLog({
    actorId: actorUserId,
    action: "BILL_SUBMISSION_VOIDED",
    entityType: "bill_submission",
    entityId: submissionId,
    beforeState: { status: existing.status },
    afterState: { status: "VOIDED", voidReason: input.reason },
    req,
  });

  return updated!;
}
