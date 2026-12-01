import { and, asc, desc, eq, gt, gte, ilike, lte, ne, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { ConflictError, NotFoundError } from "../../common/errors/AppError.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { customerPayments, customers, sales, users } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateCustomerInput,
  CustomerLedgerQuery,
  ListCustomersQuery,
  UpdateCustomerInput,
} from "./customers.schema.js";

async function assertUniquePhone(phone: string | null | undefined, excludeCustomerId?: string) {
  if (!phone) return;
  const normalized = phone.trim();
  if (!normalized) return;

  const conditions = [eq(customers.phone, normalized)];
  if (excludeCustomerId) {
    conditions.push(ne(customers.id, excludeCustomerId));
  }

  const dup = await db
    .select({ id: customers.id })
    .from(customers)
    .where(and(...conditions))
    .limit(1);

  if (dup.length > 0) {
    throw new ConflictError(
      "A customer with this phone number already exists",
      "CUSTOMER_PHONE_EXISTS",
    );
  }
}

export async function listCustomers(query: ListCustomersQuery) {
  const conditions = [];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(customers.name, pattern),
        ilike(customers.phone, pattern),
        ilike(customers.address, pattern),
      )!,
    );
  }
  if (query.customerType) {
    conditions.push(eq(customers.customerType, query.customerType));
  }
  if (query.activeOnly) {
    conditions.push(eq(customers.isActive, true));
  }
  if (query.isActive !== undefined) {
    conditions.push(eq(customers.isActive, query.isActive));
  }
  if (query.withDueOnly) {
    conditions.push(gt(customers.currentDue, "0.00"));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const orderByCols = query.withDueOnly
    ? [desc(customers.currentDue), asc(customers.name)]
    : [asc(customers.name)];

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(customers)
      .where(whereClause)
      .orderBy(...orderByCols)
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(customers)
      .where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function createCustomer(input: CreateCustomerInput, req: Request) {
  const normalizedPhone = input.phone?.trim() || null;
  await assertUniquePhone(normalizedPhone);

  const opening = toMoneyString(input.openingDue);
  const creditLimit =
    input.creditLimit !== undefined && input.creditLimit !== null
      ? toMoneyString(input.creditLimit)
      : null;

  const rows = await db
    .insert(customers)
    .values({
      name: input.name,
      phone: normalizedPhone,
      customerType: input.customerType,
      address: input.address ?? null,
      creditLimit,
      openingDue: opening,
      currentDue: opening,
      isWalkIn: false,
      notes: input.notes ?? null,
      createdBy: req.auth?.userId ?? null,
    })
    .returning();

  const created = rows[0]!;
  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "CUSTOMER_CREATED",
    entityType: "customer",
    entityId: created.id,
    afterState: {
      name: created.name,
      customerType: created.customerType,
      openingDue: created.openingDue,
      creditLimit: created.creditLimit,
    },
    req,
  });

  return created;
}

export async function updateCustomer(
  customerId: string,
  input: UpdateCustomerInput,
  req: Request,
) {
  const existingRows = await db
    .select()
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  const existing = existingRows[0];

  if (!existing) {
    throw new NotFoundError("Customer not found", "CUSTOMER_NOT_FOUND");
  }

  if (existing.isWalkIn) {
    if (input.isActive === false) {
      throw new ConflictError(
        "The default Walk-in Customer cannot be deactivated",
        "WALK_IN_PROTECTED",
      );
    }
    if (input.creditLimit !== undefined && input.creditLimit !== null && input.creditLimit > 0) {
      throw new ConflictError(
        "Walk-in Customer stays cash-only and cannot carry Baki credit",
        "WALK_IN_NO_CREDIT",
      );
    }
  }

  const normalizedPhone =
    input.phone !== undefined ? input.phone?.trim() || null : undefined;
  if (normalizedPhone !== undefined && normalizedPhone !== existing.phone) {
    await assertUniquePhone(normalizedPhone, customerId);
  }

  const rows = await db
    .update(customers)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
      ...(input.customerType !== undefined ? { customerType: input.customerType } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.creditLimit !== undefined
        ? {
            creditLimit:
              input.creditLimit === null ? null : toMoneyString(input.creditLimit),
          }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(customers.id, customerId))
    .returning();

  const updated = rows[0]!;
  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "CUSTOMER_UPDATED",
    entityType: "customer",
    entityId: customerId,
    beforeState: {
      name: existing.name,
      customerType: existing.customerType,
      creditLimit: existing.creditLimit,
      isActive: existing.isActive,
    },
    afterState: {
      name: updated.name,
      customerType: updated.customerType,
      creditLimit: updated.creditLimit,
      isActive: updated.isActive,
    },
    req,
  });

  return updated;
}

export async function getCustomerLedger(
  customerId: string,
  query: CustomerLedgerQuery = {},
) {
  const customerRows = await db
    .select()
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  const customer = customerRows[0];

  if (!customer) {
    throw new NotFoundError("Customer not found", "CUSTOMER_NOT_FOUND");
  }

  const fromDate = query.from ? new Date(`${query.from}T00:00:00.000+06:00`) : null;
  const toDate = query.to ? new Date(`${query.to}T23:59:59.999+06:00`) : null;

  const recentSalesConds = [eq(sales.customerId, customerId)];
  if (fromDate) recentSalesConds.push(gte(sales.createdAt, fromDate));
  if (toDate) recentSalesConds.push(lte(sales.createdAt, toDate));

  const recentPayConds = [eq(customerPayments.customerId, customerId)];
  if (fromDate) recentPayConds.push(gte(customerPayments.paidAt, fromDate));
  if (toDate) recentPayConds.push(lte(customerPayments.paidAt, toDate));

  const [unpaidSales, recentSales, recentPayments] = await Promise.all([
    db
      .select({
        id: sales.id,
        invoiceNo: sales.invoiceNo,
        defaultSaleMode: sales.defaultSaleMode,
        totalAmount: sales.totalAmount,
        paidAmount: sales.paidAmount,
        dueAmount: sales.dueAmount,
        paymentStatus: sales.paymentStatus,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .where(
        and(
          eq(sales.customerId, customerId),
          eq(sales.status, "COMPLETED"),
          gt(sales.dueAmount, "0.00"),
        ),
      )
      .orderBy(asc(sales.createdAt)),
    db
      .select({
        id: sales.id,
        invoiceNo: sales.invoiceNo,
        defaultSaleMode: sales.defaultSaleMode,
        totalAmount: sales.totalAmount,
        paidAmount: sales.paidAmount,
        dueAmount: sales.dueAmount,
        paymentStatus: sales.paymentStatus,
        status: sales.status,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .where(and(...recentSalesConds))
      .orderBy(desc(sales.createdAt))
      .limit(50),
    db
      .select({
        id: customerPayments.id,
        receiptNo: customerPayments.receiptNo,
        customerId: customerPayments.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        customerType: customers.customerType,
        amount: customerPayments.amount,
        paymentMethod: customerPayments.paymentMethod,
        referenceNo: customerPayments.referenceNo,
        status: customerPayments.status,
        receivedByName: users.name,
        paidAt: customerPayments.paidAt,
        invoiceCount: sql<number>`(SELECT count(*)::int FROM customer_payment_allocations cpa WHERE cpa.customer_payment_id = ${customerPayments.id})`,
      })
      .from(customerPayments)
      .innerJoin(customers, eq(customerPayments.customerId, customers.id))
      .innerJoin(users, eq(customerPayments.receivedBy, users.id))
      .where(and(...recentPayConds))
      .orderBy(desc(customerPayments.paidAt))
      .limit(50),
  ]);

  const openInvoiceDueDec = unpaidSales.reduce(
    (sum, s) => sum.plus(dec(s.dueAmount)),
    dec(0),
  );
  const unallocatedDueDec = dec(customer.currentDue).minus(openInvoiceDueDec);

  return {
    customer,
    openInvoiceDueTotal: toMoneyString(openInvoiceDueDec),
    unallocatedDue: toMoneyString(unallocatedDueDec.lessThan(0) ? 0 : unallocatedDueDec),
    unpaidSales,
    recentSales,
    recentPayments,
  };
}
