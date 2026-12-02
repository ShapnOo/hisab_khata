import crypto from "node:crypto";
import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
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
  customerPaymentAllocations,
  customerPayments,
  customers,
  sales,
  users,
} from "../../db/schema/index.js";
import {
  claimIdempotencyInTx,
  completeIdempotencyInTx,
} from "../../middleware/idempotency.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateCustomerPaymentInput,
  ListCustomerPaymentsQuery,
  VoidCustomerPaymentInput,
} from "./customerPayments.schema.js";

function generateReceiptNo(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `RCP-${datePart}-${suffix}`;
}

export async function listCustomerPayments(query: ListCustomerPaymentsQuery) {
  const conditions = [];
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(customerPayments.receiptNo, pattern),
        ilike(customerPayments.referenceNo, pattern),
        ilike(customers.name, pattern),
        ilike(customers.phone, pattern),
      )!,
    );
  }
  if (query.customerId) conditions.push(eq(customerPayments.customerId, query.customerId));
  if (query.paymentMethod) conditions.push(eq(customerPayments.paymentMethod, query.paymentMethod));
  if (query.status) conditions.push(eq(customerPayments.status, query.status));
  if (query.from) conditions.push(gte(customerPayments.paidAt, new Date(`${query.from}T00:00:00.000+06:00`)));
  if (query.to) conditions.push(lte(customerPayments.paidAt, new Date(`${query.to}T23:59:59.999+06:00`)));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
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
      .where(whereClause)
      .orderBy(desc(customerPayments.paidAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(customerPayments)
      .innerJoin(customers, eq(customerPayments.customerId, customers.id))
      .where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, countRows[0]?.count ?? 0),
  };
}

export async function getCustomerPaymentById(
  paymentId: string,
  executor: Pick<typeof db, "select"> = db,
) {
  const rows = await executor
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
      notes: customerPayments.notes,
      status: customerPayments.status,
      receivedByName: users.name,
      paidAt: customerPayments.paidAt,
      voidedAt: customerPayments.voidedAt,
      voidReason: customerPayments.voidReason,
    })
    .from(customerPayments)
    .innerJoin(customers, eq(customerPayments.customerId, customers.id))
    .innerJoin(users, eq(customerPayments.receivedBy, users.id))
    .where(eq(customerPayments.id, paymentId))
    .limit(1);

  const payment = rows[0];
  if (!payment) {
    throw new NotFoundError("Customer Baki receipt not found", "CUSTOMER_PAYMENT_NOT_FOUND");
  }

  const allocations = await executor
    .select({
      id: customerPaymentAllocations.id,
      saleId: sales.id,
      invoiceNo: sales.invoiceNo,
      defaultSaleMode: sales.defaultSaleMode,
      saleDate: sales.createdAt,
      saleTotal: sales.totalAmount,
      saleDueAfter: sales.dueAmount,
      allocatedAmount: customerPaymentAllocations.allocatedAmount,
    })
    .from(customerPaymentAllocations)
    .innerJoin(sales, eq(customerPaymentAllocations.saleId, sales.id))
    .where(eq(customerPaymentAllocations.customerPaymentId, paymentId));

  const allocatedInvoiceTotalDec = allocations.reduce(
    (sum, a) => sum.plus(dec(a.allocatedAmount)),
    dec(0),
  );
  const generalCollectedDec = dec(payment.amount).minus(allocatedInvoiceTotalDec);

  return {
    ...payment,
    invoiceCount: allocations.length,
    allocatedInvoiceTotal: toMoneyString(allocatedInvoiceTotalDec),
    generalCollectedAmount: toMoneyString(generalCollectedDec.lessThan(0) ? 0 : generalCollectedDec),
    allocations,
  };
}

export async function collectCustomerPayment(input: CreateCustomerPaymentInput, req: Request) {
  const txResult = await db.transaction(async (tx) => {
    const idem = await claimIdempotencyInTx(tx, req);
    if (idem.cached) {
      return {
        statusCode: idem.cached.statusCode,
        body: idem.cached.responseBody,
        replayed: true as const,
        detail: null,
      };
    }

    const custRes = await tx.execute(
      sql`SELECT id, name, current_due, is_walk_in FROM customers WHERE id = ${input.customerId} FOR UPDATE`,
    );
    const customer = custRes.rows[0] as
      | { id: string; name: string; current_due: string; is_walk_in: boolean }
      | undefined;

    if (!customer) {
      throw new NotFoundError("Customer not found", "CUSTOMER_NOT_FOUND");
    }

    if (customer.is_walk_in) {
      throw new BadRequestError(
        "Walk-in Customer does not maintain a Baki credit ledger",
        "WALK_IN_NO_BAKI",
      );
    }

    const allocations = input.allocations ?? [];
    const generalDec = dec(input.generalAmount ?? 0).toDecimalPlaces(2);

    const saleStateMap = new Map<
      string,
      {
        id: string;
        invoiceNo: string;
        total: ReturnType<typeof dec>;
        paid: ReturnType<typeof dec>;
        due: ReturnType<typeof dec>;
      }
    >();

    if (allocations.length > 0) {
      const sortedSaleIds = allocations.map((a) => a.saleId).sort();
      const salesRes = await tx.execute(
        sql`SELECT id, invoice_no, customer_id, total_amount, paid_amount, due_amount, status FROM sales WHERE id IN (${sql.join(
          sortedSaleIds.map((id) => sql`${id}`),
          sql`, `,
        )}) ORDER BY id FOR UPDATE`,
      );

      for (const row of salesRes.rows as Array<{
        id: string;
        invoice_no: string;
        customer_id: string;
        total_amount: string;
        paid_amount: string;
        due_amount: string;
        status: string;
      }>) {
        if (row.customer_id !== input.customerId) {
          throw new BadRequestError(
            `Invoice ${row.invoice_no} does not belong to the selected customer`,
            "SALE_CUSTOMER_MISMATCH",
          );
        }
        if (row.status === "VOIDED") {
          throw new ConflictError(
            `Cannot collect Baki against voided invoice ${row.invoice_no}`,
            "SALE_VOIDED",
          );
        }
        saleStateMap.set(row.id, {
          id: row.id,
          invoiceNo: row.invoice_no,
          total: dec(row.total_amount),
          paid: dec(row.paid_amount),
          due: dec(row.due_amount),
        });
      }

      if (saleStateMap.size !== allocations.length) {
        throw new NotFoundError("One or more selected sales invoices were not found", "SALE_NOT_FOUND");
      }
    }

    // Check unallocated ledger balance invariant: current_due = unallocated_due + SUM(open sale due_amounts)
    const openInvRes = await tx.execute(
      sql`SELECT COALESCE(SUM(due_amount), 0)::numeric(14,2) AS open_invoice_due FROM sales WHERE customer_id = ${input.customerId} AND status = 'COMPLETED' AND due_amount > 0`,
    );
    const openInvoiceDueDec = dec(
      (openInvRes.rows[0] as { open_invoice_due: string } | undefined)?.open_invoice_due ?? "0.00",
    );
    const currentDueDec = dec(customer.current_due);
    const unallocatedDueDec = currentDueDec.minus(openInvoiceDueDec);

    if (generalDec.greaterThan(unallocatedDueDec)) {
      throw new BadRequestError(
        `General Baki collection (${generalDec.toFixed(2)}) exceeds opening/unallocated Baki balance (${Math.max(0, Number(unallocatedDueDec.toFixed(2))).toFixed(2)}). Allocate directly to unpaid invoices for invoice dues.`,
        "EXCEEDS_UNALLOCATED_BAKI",
      );
    }

    let allocatedSumDec = dec(0);
    for (const alloc of allocations) {
      const st = saleStateMap.get(alloc.saleId)!;
      const allocDec = dec(alloc.amount).toDecimalPlaces(2);
      if (allocDec.greaterThan(st.due)) {
        throw new BadRequestError(
          `Collection (${allocDec.toFixed(2)}) exceeds remaining due (${st.due.toFixed(2)}) on invoice ${st.invoiceNo}`,
          "ALLOCATION_EXCEEDS_DUE",
        );
      }

      const nextPaid = st.paid.plus(allocDec);
      const nextDue = st.due.minus(allocDec);
      const nextStatus = nextDue.equals(0) ? "PAID" : "PARTIAL";

      await tx
        .update(sales)
        .set({
          paidAmount: toMoneyString(nextPaid),
          dueAmount: toMoneyString(nextDue),
          paymentStatus: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(sales.id, st.id));

      allocatedSumDec = allocatedSumDec.plus(allocDec);
    }

    const totalReceiptDec = generalDec.plus(allocatedSumDec);
    if (totalReceiptDec.lessThanOrEqualTo(0)) {
      throw new BadRequestError("Collection amount must be greater than 0", "INVALID_AMOUNT");
    }
    if (totalReceiptDec.greaterThan(currentDueDec)) {
      throw new BadRequestError(
        `Total collection (${totalReceiptDec.toFixed(2)}) cannot exceed customer due (${currentDueDec.toFixed(2)})`,
        "AMOUNT_EXCEEDS_DUE",
      );
    }

    const receiptRows = await tx
      .insert(customerPayments)
      .values({
        receiptNo: generateReceiptNo(),
        customerId: input.customerId,
        saleId: allocations.length === 1 && generalDec.equals(0) ? allocations[0]!.saleId : null,
        amount: toMoneyString(totalReceiptDec),
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo ?? null,
        notes: input.notes ?? null,
        status: "COMPLETED",
        receivedBy: req.auth!.userId,
        paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
      })
      .returning({ id: customerPayments.id });

    const paymentId = receiptRows[0]!.id;

    if (allocations.length > 0) {
      await tx.insert(customerPaymentAllocations).values(
        allocations.map((alloc) => ({
          customerPaymentId: paymentId,
          saleId: alloc.saleId,
          allocatedAmount: toMoneyString(alloc.amount),
        })),
      );
    }

    const nextDueDec = currentDueDec.minus(totalReceiptDec);
    await tx
      .update(customers)
      .set({
        currentDue: toMoneyString(nextDueDec.lessThan(0) ? 0 : nextDueDec),
        updatedAt: new Date(),
      })
      .where(eq(customers.id, input.customerId));

    const detail = await getCustomerPaymentById(paymentId, tx);
    const responseEnvelope = { success: true, data: detail };
    await completeIdempotencyInTx(tx, idem.recordId!, 201, responseEnvelope);

    return {
      statusCode: 201,
      body: responseEnvelope,
      replayed: false as const,
      detail,
    };
  });

  if (txResult.replayed) {
    return { statusCode: txResult.statusCode, body: txResult.body, replayed: true };
  }

  const detail = txResult.detail!;

  await recordAuditLog({
    actorId: req.auth!.userId,
    action: "CUSTOMER_BAKI_COLLECTED",
    entityType: "customer_payment",
    entityId: detail.id,
    afterState: {
      receiptNo: detail.receiptNo,
      customerId: input.customerId,
      amount: detail.amount,
      generalCollectedAmount: detail.generalCollectedAmount,
      invoiceCount: detail.allocations.length,
      paymentMethod: detail.paymentMethod,
    },
    req,
  });

  return { statusCode: 201, body: txResult.body, replayed: false };
}

export async function voidCustomerPayment(
  paymentId: string,
  input: VoidCustomerPaymentInput,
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
      sql`SELECT id, receipt_no, customer_id, sale_id, amount, status FROM customer_payments WHERE id = ${paymentId} FOR UPDATE`,
    );
    const payment = payRes.rows[0] as
      | {
          id: string;
          receipt_no: string;
          customer_id: string;
          sale_id: string | null;
          amount: string;
          status: string;
        }
      | undefined;

    if (!payment) {
      throw new NotFoundError("Customer Baki receipt not found", "CUSTOMER_PAYMENT_NOT_FOUND");
    }

    if (payment.status === "VOIDED") {
      throw new ConflictError("This receipt has already been voided", "ALREADY_VOIDED");
    }

    const custRes = await tx.execute(
      sql`SELECT current_due FROM customers WHERE id = ${payment.customer_id} FOR UPDATE`,
    );
    const customer = custRes.rows[0] as { current_due: string };

    const allocs = await tx
      .select()
      .from(customerPaymentAllocations)
      .where(eq(customerPaymentAllocations.customerPaymentId, paymentId));

    const effectiveAllocs =
      allocs.length > 0
        ? allocs.map((a) => ({ saleId: a.saleId, allocatedAmount: a.allocatedAmount }))
        : payment.sale_id
          ? [{ saleId: payment.sale_id, allocatedAmount: payment.amount }]
          : [];

    if (effectiveAllocs.length > 0) {
      const sortedSaleIds = effectiveAllocs.map((a) => a.saleId).sort();
      const salesRes = await tx.execute(
        sql`SELECT id, paid_amount, due_amount FROM sales WHERE id IN (${sql.join(
          sortedSaleIds.map((id) => sql`${id}`),
          sql`, `,
        )}) ORDER BY id FOR UPDATE`,
      );
      const saleMap = new Map<string, { paid: string; due: string }>();
      for (const r of salesRes.rows as Array<{ id: string; paid_amount: string; due_amount: string }>) {
        saleMap.set(r.id, { paid: r.paid_amount, due: r.due_amount });
      }

      for (const alloc of effectiveAllocs) {
        const cur = saleMap.get(alloc.saleId);
        if (!cur) continue;
        const nextPaid = dec(cur.paid).minus(dec(alloc.allocatedAmount));
        const nextDue = dec(cur.due).plus(dec(alloc.allocatedAmount));
        const nextStatus = nextPaid.lessThanOrEqualTo(0) ? "DUE" : "PARTIAL";

        await tx
          .update(sales)
          .set({
            paidAmount: toMoneyString(nextPaid.lessThan(0) ? 0 : nextPaid),
            dueAmount: toMoneyString(nextDue),
            paymentStatus: nextStatus,
            updatedAt: new Date(),
          })
          .where(eq(sales.id, alloc.saleId));
      }
    }

    const restoredDue = dec(customer.current_due).plus(dec(payment.amount));
    await tx
      .update(customers)
      .set({
        currentDue: toMoneyString(restoredDue),
        updatedAt: new Date(),
      })
      .where(eq(customers.id, payment.customer_id));

    await tx
      .update(customerPayments)
      .set({
        status: "VOIDED",
        voidedAt: new Date(),
        voidedBy: req.auth!.userId,
        voidReason: input.reason,
      })
      .where(eq(customerPayments.id, paymentId));
  });

  await recordAuditLog({
    actorId: req.auth!.userId,
    action: "CUSTOMER_BAKI_VOIDED",
    entityType: "customer_payment",
    entityId: paymentId,
    severity: "WARN",
    metadata: { reason: input.reason },
    req,
  });

  return getCustomerPaymentById(paymentId);
}
