import crypto from "node:crypto";
import { and, asc, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { env } from "../../config/env.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../common/errors/AppError.js";
import { verifyPassword } from "../../common/utils/crypto.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import {
  purchases,
  supplierPaymentAllocations,
  supplierPaymentAttachments,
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
  CreateSupplierPaymentInput,
  ListSupplierPaymentsQuery,
  VoidSupplierPaymentInput,
} from "./supplierPayments.schema.js";

function generateVoucherNo(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `VCH-${datePart}-${suffix}`;
}

export async function listSupplierPayments(query: ListSupplierPaymentsQuery) {
  const conditions = [];
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(supplierPayments.voucherNo, pattern),
        ilike(supplierPayments.referenceNo, pattern),
        ilike(suppliers.name, pattern),
        ilike(suppliers.phone, pattern),
      )!,
    );
  }
  if (query.supplierId) conditions.push(eq(supplierPayments.supplierId, query.supplierId));
  if (query.paymentMethod) conditions.push(eq(supplierPayments.paymentMethod, query.paymentMethod));
  if (query.status) conditions.push(eq(supplierPayments.status, query.status));
  if (query.from) conditions.push(gte(supplierPayments.paidAt, new Date(`${query.from}T00:00:00.000+06:00`)));
  if (query.to) conditions.push(lte(supplierPayments.paidAt, new Date(`${query.to}T23:59:59.999+06:00`)));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: supplierPayments.id,
        voucherNo: supplierPayments.voucherNo,
        supplierId: supplierPayments.supplierId,
        supplierName: suppliers.name,
        supplierCompany: suppliers.companyName,
        amount: supplierPayments.amount,
        paymentMethod: supplierPayments.paymentMethod,
        referenceNo: supplierPayments.referenceNo,
        status: supplierPayments.status,
        paidByName: users.name,
        paidAt: supplierPayments.paidAt,
        receiveCount: sql<number>`(SELECT count(*)::int FROM supplier_payment_allocations spa WHERE spa.supplier_payment_id = ${supplierPayments.id})`,
      })
      .from(supplierPayments)
      .innerJoin(suppliers, eq(supplierPayments.supplierId, suppliers.id))
      .innerJoin(users, eq(supplierPayments.paidBy, users.id))
      .where(whereClause)
      .orderBy(desc(supplierPayments.paidAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(supplierPayments)
      .innerJoin(suppliers, eq(supplierPayments.supplierId, suppliers.id))
      .where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function getSupplierPaymentById(
  paymentId: string,
  executor: Pick<typeof db, "select"> = db,
) {
  const rows = await executor
    .select({
      id: supplierPayments.id,
      voucherNo: supplierPayments.voucherNo,
      supplierId: supplierPayments.supplierId,
      supplierName: suppliers.name,
      supplierCompany: suppliers.companyName,
      amount: supplierPayments.amount,
      paymentMethod: supplierPayments.paymentMethod,
      referenceNo: supplierPayments.referenceNo,
      notes: supplierPayments.notes,
      status: supplierPayments.status,
      paidByName: users.name,
      paidAt: supplierPayments.paidAt,
      voidedAt: supplierPayments.voidedAt,
      voidReason: supplierPayments.voidReason,
    })
    .from(supplierPayments)
    .innerJoin(suppliers, eq(supplierPayments.supplierId, suppliers.id))
    .innerJoin(users, eq(supplierPayments.paidBy, users.id))
    .where(eq(supplierPayments.id, paymentId))
    .limit(1);

  const payment = rows[0];
  if (!payment) {
    throw new NotFoundError("Supplier payment voucher not found", "SUPPLIER_PAYMENT_NOT_FOUND");
  }

  const [allocations, attachments] = await Promise.all([
    executor
      .select({
        id: supplierPaymentAllocations.id,
        purchaseId: purchases.id,
        purchaseNo: purchases.purchaseNo,
        purchaseDate: purchases.purchaseDate,
        supplierInvoiceNo: purchases.supplierInvoiceNo,
        purchaseTotal: purchases.totalAmount,
        purchaseDueAfter: purchases.dueAmount,
        allocatedAmount: supplierPaymentAllocations.allocatedAmount,
      })
      .from(supplierPaymentAllocations)
      .innerJoin(purchases, eq(supplierPaymentAllocations.purchaseId, purchases.id))
      .where(eq(supplierPaymentAllocations.supplierPaymentId, paymentId)),
    executor
      .select({
        id: supplierPaymentAttachments.id,
        originalFilename: supplierPaymentAttachments.originalFilename,
        mimeType: supplierPaymentAttachments.mimeType,
        fileSizeBytes: supplierPaymentAttachments.fileSizeBytes,
        createdAt: supplierPaymentAttachments.createdAt,
      })
      .from(supplierPaymentAttachments)
      .where(eq(supplierPaymentAttachments.supplierPaymentId, paymentId))
      .orderBy(asc(supplierPaymentAttachments.createdAt)),
  ]);

  return {
    ...payment,
    allocations,
    attachments,
  };
}

export async function createMultiReceiveSupplierPayment(
  input: CreateSupplierPaymentInput,
  req: Request,
) {
  const txResult = await db.transaction(async (tx) => {
    const idem = await claimIdempotencyInTx(tx, req);
    if (idem.cached) {
      return {
        statusCode: idem.cached.statusCode,
        body: idem.cached.responseBody,
        replayed: true as const,
        fullVoucher: null,
      };
    }

    const supRes = await tx.execute(
      sql`SELECT id, name, current_payable FROM suppliers WHERE id = ${input.supplierId} FOR UPDATE`,
    );
    const supplierRow = supRes.rows[0] as
      | { id: string; name: string; current_payable: string }
      | undefined;

    if (!supplierRow) {
      throw new NotFoundError("Supplier not found", "SUPPLIER_NOT_FOUND");
    }

    const sortedPurchaseIds = input.allocations.map((a) => a.purchaseId).sort();
    const lockedPurchasesRes = await tx.execute(
      sql`SELECT id, purchase_no, supplier_id, total_amount, paid_amount, due_amount, status FROM purchases WHERE id IN (${sql.join(
        sortedPurchaseIds.map((id) => sql`${id}`),
        sql`, `,
      )}) ORDER BY id FOR UPDATE`,
    );

    const purchaseMap = new Map<
      string,
      {
        id: string;
        purchaseNo: string;
        supplierId: string;
        total: ReturnType<typeof dec>;
        paid: ReturnType<typeof dec>;
        due: ReturnType<typeof dec>;
        status: string;
      }
    >();

    for (const row of lockedPurchasesRes.rows as Array<{
      id: string;
      purchase_no: string;
      supplier_id: string;
      total_amount: string;
      paid_amount: string;
      due_amount: string;
      status: string;
    }>) {
      purchaseMap.set(row.id, {
        id: row.id,
        purchaseNo: row.purchase_no,
        supplierId: row.supplier_id,
        total: dec(row.total_amount),
        paid: dec(row.paid_amount),
        due: dec(row.due_amount),
        status: row.status,
      });
    }

    if (purchaseMap.size !== sortedPurchaseIds.length) {
      throw new NotFoundError("One or more purchase receives were not found", "PURCHASE_NOT_FOUND");
    }

    let totalPaymentDec = dec(0);

    for (const alloc of input.allocations) {
      const target = purchaseMap.get(alloc.purchaseId)!;
      if (target.supplierId !== input.supplierId) {
        throw new BadRequestError(
          `Receive ${target.purchaseNo} does not belong to the selected supplier`,
          "SUPPLIER_MISMATCH",
        );
      }
      if (target.status !== "COMPLETED") {
        throw new ConflictError(
          `Receive ${target.purchaseNo} is voided and cannot be paid`,
          "PURCHASE_VOIDED",
        );
      }

      const allocDec = dec(alloc.amount).toDecimalPlaces(2);
      if (allocDec.greaterThan(target.due)) {
        throw new BadRequestError(
          `Payment ${allocDec.toFixed(2)} exceeds remaining due (${target.due.toFixed(2)}) for receive ${target.purchaseNo}`,
          "ALLOCATION_EXCEEDS_DUE",
        );
      }
      totalPaymentDec = totalPaymentDec.plus(allocDec);
    }

    const voucherNo = generateVoucherNo();
    const paidTimestamp = input.paidAt ? new Date(input.paidAt) : new Date();

    const paymentRows = await tx
      .insert(supplierPayments)
      .values({
        voucherNo,
        supplierId: input.supplierId,
        purchaseId: input.allocations.length === 1 ? input.allocations[0]!.purchaseId : null,
        amount: toMoneyString(totalPaymentDec),
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo ?? null,
        notes: input.notes ?? null,
        status: "COMPLETED",
        paidBy: req.auth!.userId,
        paidAt: paidTimestamp,
      })
      .returning({ id: supplierPayments.id });

    const createdPaymentId = paymentRows[0]!.id;

    for (const alloc of input.allocations) {
      const target = purchaseMap.get(alloc.purchaseId)!;
      const allocDec = dec(alloc.amount).toDecimalPlaces(2);
      const nextPaid = target.paid.plus(allocDec);
      const nextDue = target.due.minus(allocDec);
      const nextStatus = nextDue.equals(0) ? "PAID" : "PARTIAL";

      await tx.insert(supplierPaymentAllocations).values({
        supplierPaymentId: createdPaymentId,
        purchaseId: target.id,
        allocatedAmount: toMoneyString(allocDec),
      });

      await tx
        .update(purchases)
        .set({
          paidAmount: toMoneyString(nextPaid),
          dueAmount: toMoneyString(nextDue),
          paymentStatus: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(purchases.id, target.id));
    }

    const nextPayable = dec(supplierRow.current_payable).minus(totalPaymentDec);
    await tx
      .update(suppliers)
      .set({
        currentPayable: toMoneyString(nextPayable.lessThan(0) ? 0 : nextPayable),
        updatedAt: new Date(),
      })
      .where(eq(suppliers.id, input.supplierId));

    const fullVoucher = await getSupplierPaymentById(createdPaymentId, tx);
    const responseEnvelope = { success: true, data: fullVoucher };
    await completeIdempotencyInTx(tx, idem.recordId!, 201, responseEnvelope);

    return {
      statusCode: 201,
      body: responseEnvelope,
      replayed: false as const,
      fullVoucher,
    };
  });

  if (txResult.replayed) {
    return { statusCode: txResult.statusCode, body: txResult.body, replayed: true };
  }

  const fullVoucher = txResult.fullVoucher!;

  await recordAuditLog({
    actorId: req.auth!.userId,
    action: "SUPPLIER_PAYMENT_CREATED",
    entityType: "supplier_payment",
    entityId: fullVoucher.id,
    afterState: {
      voucherNo: fullVoucher.voucherNo,
      supplierId: input.supplierId,
      amount: fullVoucher.amount,
      receiveCount: fullVoucher.allocations.length,
    },
    req,
  });

  return { statusCode: 201, body: txResult.body, replayed: false };
}

export async function voidSupplierPayment(
  paymentId: string,
  input: VoidSupplierPaymentInput,
  req: Request,
) {
  const [actor] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, req.auth!.userId))
    .limit(1);
  if (!actor || !(await verifyPassword(actor.passwordHash, input.password))) {
    throw new ForbiddenError(
      "Incorrect account password. Payment cannot be voided.",
      "INVALID_PASSWORD",
    );
  }

  await db.transaction(async (tx) => {
    const payRes = await tx.execute(
      sql`SELECT * FROM supplier_payments WHERE id = ${paymentId} FOR UPDATE`,
    );
    const payment = payRes.rows[0] as
      | {
          id: string;
          voucher_no: string;
          supplier_id: string;
          amount: string;
          status: string;
        }
      | undefined;

    if (!payment) {
      throw new NotFoundError("Supplier payment voucher not found", "SUPPLIER_PAYMENT_NOT_FOUND");
    }

    if (payment.status === "VOIDED") {
      throw new ConflictError("Supplier payment voucher is already voided", "ALREADY_VOIDED");
    }

    const allocations = await tx
      .select()
      .from(supplierPaymentAllocations)
      .where(eq(supplierPaymentAllocations.supplierPaymentId, paymentId));

    if (allocations.length > 0) {
      const sortedPurchaseIds = allocations.map((a) => a.purchaseId).sort();
      const lockedPurchasesRes = await tx.execute(
        sql`SELECT id, total_amount, paid_amount, due_amount FROM purchases WHERE id IN (${sql.join(
          sortedPurchaseIds.map((id) => sql`${id}`),
          sql`, `,
        )}) ORDER BY id FOR UPDATE`,
      );

      const purchaseMap = new Map<
        string,
        { paid: ReturnType<typeof dec>; due: ReturnType<typeof dec> }
      >();

      for (const row of lockedPurchasesRes.rows as Array<{
        id: string;
        paid_amount: string;
        due_amount: string;
      }>) {
        purchaseMap.set(row.id, {
          paid: dec(row.paid_amount),
          due: dec(row.due_amount),
        });
      }

      for (const alloc of allocations) {
        const pState = purchaseMap.get(alloc.purchaseId)!;
        const allocDec = dec(alloc.allocatedAmount);
        const nextPaid = pState.paid.minus(allocDec);
        const nextDue = pState.due.plus(allocDec);
        const nextStatus = nextPaid.lessThanOrEqualTo(0) ? "DUE" : "PARTIAL";

        await tx
          .update(purchases)
          .set({
            paidAmount: toMoneyString(nextPaid.lessThan(0) ? 0 : nextPaid),
            dueAmount: toMoneyString(nextDue),
            paymentStatus: nextStatus,
            updatedAt: new Date(),
          })
          .where(eq(purchases.id, alloc.purchaseId));
      }
    }

    const supRes = await tx.execute(
      sql`SELECT current_payable FROM suppliers WHERE id = ${payment.supplier_id} FOR UPDATE`,
    );
    const supRow = supRes.rows[0] as { current_payable: string };
    const restoredPayable = dec(supRow.current_payable).plus(dec(payment.amount));

    await tx
      .update(suppliers)
      .set({
        currentPayable: toMoneyString(restoredPayable),
        updatedAt: new Date(),
      })
      .where(eq(suppliers.id, payment.supplier_id));

    await tx
      .update(supplierPayments)
      .set({
        status: "VOIDED",
        voidedAt: new Date(),
        voidedBy: req.auth!.userId,
        voidReason: input.reason,
      })
      .where(eq(supplierPayments.id, paymentId));
  });

  await recordAuditLog({
    actorId: req.auth!.userId,
    action: "SUPPLIER_PAYMENT_VOIDED",
    entityType: "supplier_payment",
    entityId: paymentId,
    severity: "WARN",
    metadata: { reason: input.reason },
    req,
  });

  return getSupplierPaymentById(paymentId);
}

export async function addSupplierPaymentAttachments(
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
      const saved = await savePrivateFile("supplier-payments", file.ext, file.buffer);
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
        sql`SELECT id FROM supplier_payments WHERE id = ${paymentId} FOR UPDATE`,
      );
      if (lockedPayment.rows.length === 0) {
        throw new NotFoundError("Supplier payment voucher not found", "SUPPLIER_PAYMENT_NOT_FOUND");
      }

      const existingCountRows = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(supplierPaymentAttachments)
        .where(eq(supplierPaymentAttachments.supplierPaymentId, paymentId));
      const existingCount = existingCountRows[0]?.count ?? 0;
      if (existingCount + files.length > env.MAX_ATTACHMENTS_PER_PURCHASE) {
        throw new BadRequestError(
          `A payment voucher can have at most ${env.MAX_ATTACHMENTS_PER_PURCHASE} attachments`,
          "TOO_MANY_ATTACHMENTS",
        );
      }

      return tx
        .insert(supplierPaymentAttachments)
        .values(
          storedFiles.map((f) => ({
            supplierPaymentId: paymentId,
            originalFilename: f.originalFilename,
            storageKey: f.storageKey,
            mimeType: f.mimeType,
            fileSizeBytes: f.sizeBytes,
            sha256Checksum: f.sha256Checksum,
            uploadedBy: req.auth!.userId,
          })),
        )
        .returning({
          id: supplierPaymentAttachments.id,
          originalFilename: supplierPaymentAttachments.originalFilename,
          mimeType: supplierPaymentAttachments.mimeType,
          fileSizeBytes: supplierPaymentAttachments.fileSizeBytes,
          createdAt: supplierPaymentAttachments.createdAt,
        });
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      action: "SUPPLIER_PAYMENT_ATTACHMENTS_ADDED",
      entityType: "supplier_payment",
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

export async function getSupplierPaymentAttachmentFile(paymentId: string, attachmentId: string) {
  const rows = await db
    .select()
    .from(supplierPaymentAttachments)
    .where(
      and(
        eq(supplierPaymentAttachments.id, attachmentId),
        eq(supplierPaymentAttachments.supplierPaymentId, paymentId),
      ),
    )
    .limit(1);

  const attachment = rows[0];
  if (!attachment) {
    throw new NotFoundError("Payment attachment not found", "ATTACHMENT_NOT_FOUND");
  }

  const buffer = await readPrivateFile(attachment.storageKey);
  return {
    buffer,
    mimeType: attachment.mimeType,
    originalFilename: attachment.originalFilename,
  };
}
