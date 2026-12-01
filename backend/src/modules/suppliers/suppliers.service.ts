import { and, asc, desc, eq, gt, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { NotFoundError } from "../../common/errors/AppError.js";
import { toMoneyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { purchases, supplierPayments, suppliers } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateSupplierInput,
  ListSuppliersQuery,
  SupplierLedgerQuery,
  UpdateSupplierInput,
} from "./suppliers.schema.js";

export async function listSuppliers(query: ListSuppliersQuery) {
  const conditions = [];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(suppliers.name, pattern),
        ilike(suppliers.companyName, pattern),
        ilike(suppliers.phone, pattern),
      )!,
    );
  }
  if (query.activeOnly) {
    conditions.push(eq(suppliers.isActive, true));
  }
  if (query.isActive !== undefined) {
    conditions.push(eq(suppliers.isActive, query.isActive));
  }
  if (query.withPayableOnly) {
    conditions.push(gt(suppliers.currentPayable, "0.00"));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(suppliers)
      .where(whereClause)
      .orderBy(asc(suppliers.name))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(suppliers)
      .where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function createSupplier(input: CreateSupplierInput, req: Request) {
  const opening = toMoneyString(input.openingPayable);
  const rows = await db
    .insert(suppliers)
    .values({
      name: input.name,
      phone: input.phone ?? null,
      companyName: input.companyName ?? null,
      address: input.address ?? null,
      notes: input.notes ?? null,
      openingPayable: opening,
      currentPayable: opening,
      createdBy: req.auth?.userId ?? null,
    })
    .returning();

  const created = rows[0]!;
  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "SUPPLIER_CREATED",
    entityType: "supplier",
    entityId: created.id,
    afterState: { name: created.name, companyName: created.companyName },
    req,
  });

  return created;
}

export async function updateSupplier(
  supplierId: string,
  input: UpdateSupplierInput,
  req: Request,
) {
  const existingRows = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, supplierId))
    .limit(1);
  const existing = existingRows[0];

  if (!existing) {
    throw new NotFoundError("Supplier not found", "SUPPLIER_NOT_FOUND");
  }

  const rows = await db
    .update(suppliers)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.companyName !== undefined ? { companyName: input.companyName } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(suppliers.id, supplierId))
    .returning();

  const updated = rows[0]!;
  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "SUPPLIER_UPDATED",
    entityType: "supplier",
    entityId: supplierId,
    beforeState: { name: existing.name, isActive: existing.isActive },
    afterState: { name: updated.name, isActive: updated.isActive },
    req,
  });

  return updated;
}

export async function getSupplierLedger(
  supplierId: string,
  query: SupplierLedgerQuery = {},
) {
  const supplierRows = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, supplierId))
    .limit(1);
  const supplier = supplierRows[0];

  if (!supplier) {
    throw new NotFoundError("Supplier not found", "SUPPLIER_NOT_FOUND");
  }

  const purchaseConds = [eq(purchases.supplierId, supplierId)];
  if (query.from) purchaseConds.push(gte(purchases.purchaseDate, query.from));
  if (query.to) purchaseConds.push(lte(purchases.purchaseDate, query.to));

  const paymentConds = [eq(supplierPayments.supplierId, supplierId)];
  if (query.from) {
    paymentConds.push(gte(supplierPayments.paidAt, new Date(`${query.from}T00:00:00.000+06:00`)));
  }
  if (query.to) {
    paymentConds.push(lte(supplierPayments.paidAt, new Date(`${query.to}T23:59:59.999+06:00`)));
  }

  const [unpaidReceives, recentPurchases, recentPayments] = await Promise.all([
    db
      .select({
        id: purchases.id,
        purchaseNo: purchases.purchaseNo,
        supplierInvoiceNo: purchases.supplierInvoiceNo,
        purchaseDate: purchases.purchaseDate,
        totalAmount: purchases.totalAmount,
        paidAmount: purchases.paidAmount,
        dueAmount: purchases.dueAmount,
        paymentStatus: purchases.paymentStatus,
      })
      .from(purchases)
      .where(
        and(
          eq(purchases.supplierId, supplierId),
          eq(purchases.status, "COMPLETED"),
          gt(purchases.dueAmount, "0.00"),
        ),
      )
      .orderBy(asc(purchases.purchaseDate), asc(purchases.createdAt)),
    db
      .select({
        id: purchases.id,
        purchaseNo: purchases.purchaseNo,
        supplierId: purchases.supplierId,
        supplierInvoiceNo: purchases.supplierInvoiceNo,
        purchaseDate: purchases.purchaseDate,
        totalAmount: purchases.totalAmount,
        paidAmount: purchases.paidAmount,
        dueAmount: purchases.dueAmount,
        paymentStatus: purchases.paymentStatus,
        status: purchases.status,
        createdAt: purchases.createdAt,
        itemCount: sql<number>`(SELECT count(*)::int FROM purchase_items pi WHERE pi.purchase_id = ${purchases.id})`,
        attachmentCount: sql<number>`(SELECT count(*)::int FROM purchase_attachments pa WHERE pa.purchase_id = ${purchases.id})`,
      })
      .from(purchases)
      .where(and(...purchaseConds))
      .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt))
      .limit(50),
    db
      .select({
        id: supplierPayments.id,
        voucherNo: supplierPayments.voucherNo,
        supplierId: supplierPayments.supplierId,
        amount: supplierPayments.amount,
        paymentMethod: supplierPayments.paymentMethod,
        referenceNo: supplierPayments.referenceNo,
        status: supplierPayments.status,
        paidAt: supplierPayments.paidAt,
        receiveCount: sql<number>`(SELECT count(*)::int FROM supplier_payment_allocations spa WHERE spa.supplier_payment_id = ${supplierPayments.id})`,
      })
      .from(supplierPayments)
      .where(and(...paymentConds))
      .orderBy(desc(supplierPayments.paidAt))
      .limit(50),
  ]);

  return {
    supplier,
    unpaidReceives,
    recentPurchases,
    recentPayments,
  };
}
