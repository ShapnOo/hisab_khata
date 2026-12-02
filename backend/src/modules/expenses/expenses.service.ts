import crypto from "node:crypto";
import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { ConflictError, NotFoundError } from "../../common/errors/AppError.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { expenses, users } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateExpenseInput,
  ListExpensesQuery,
  VoidExpenseInput,
} from "./expenses.schema.js";

function generateExpenseNo(): string {
  const datePart = new Date(Date.now() + 6 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `EXP-${datePart}-${rand}`;
}

export async function listExpenses(query: ListExpensesQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const offset = (page - 1) * limit;

  const conds = [];
  if (query.category) conds.push(eq(expenses.category, query.category));
  if (query.status) conds.push(eq(expenses.status, query.status));
  if (query.from) conds.push(gte(expenses.expenseDate, query.from));
  if (query.to) conds.push(lte(expenses.expenseDate, query.to));
  if (query.search) {
    const q = `%${query.search}%`;
    conds.push(
      or(
        ilike(expenses.expenseNo, q),
        ilike(expenses.title, q),
        ilike(expenses.category, q),
        ilike(expenses.referenceNo, q),
      )!,
    );
  }

  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const [countRes, rows, summaryRes] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(expenses)
      .where(whereClause),
    db
      .select({
        id: expenses.id,
        expenseNo: expenses.expenseNo,
        expenseDate: expenses.expenseDate,
        category: expenses.category,
        title: expenses.title,
        amount: expenses.amount,
        paymentMethod: expenses.paymentMethod,
        referenceNo: expenses.referenceNo,
        notes: expenses.notes,
        status: expenses.status,
        voidReason: expenses.voidReason,
        voidedAt: expenses.voidedAt,
        createdBy: expenses.createdBy,
        createdByName: users.name,
        createdAt: expenses.createdAt,
      })
      .from(expenses)
      .innerJoin(users, eq(expenses.createdBy, users.id))
      .where(whereClause)
      .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({
        completedTotal: sql<string>`COALESCE(SUM(CASE WHEN ${expenses.status} = 'COMPLETED' THEN ${expenses.amount} ELSE 0 END), 0)::numeric(14,2)::text`,
      })
      .from(expenses)
      .where(whereClause),
  ]);

  return {
    items: rows,
    meta: buildPaginationMeta(page, limit, countRes[0]?.count ?? 0),
    summary: {
      completedTotal: summaryRes[0]?.completedTotal ?? "0.00",
    },
  };
}

export async function createExpense(
  input: CreateExpenseInput,
  actorUserId: string,
  req: Request,
) {
  const expenseNo = generateExpenseNo();
  const amountStr = toMoneyString(dec(input.amount));

  const [created] = await db
    .insert(expenses)
    .values({
      expenseNo,
      expenseDate: input.expenseDate,
      category: input.category,
      title: input.title,
      amount: amountStr,
      paymentMethod: input.paymentMethod,
      referenceNo: input.referenceNo || null,
      notes: input.notes || null,
      status: "COMPLETED",
      createdBy: actorUserId,
    })
    .returning();

  await recordAuditLog({
    actorId: actorUserId,
    action: "EXPENSE_CREATED",
    entityType: "expense",
    entityId: created!.id,
    afterState: created,
    req,
  });

  return created!;
}

export async function voidExpense(
  expenseId: string,
  input: VoidExpenseInput,
  actorUserId: string,
  req: Request,
) {
  const { existing, updated } = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(expenses)
      .where(eq(expenses.id, expenseId))
      .limit(1);
    const prev = rows[0];

    if (!prev) {
      throw new NotFoundError("Expense record not found", "EXPENSE_NOT_FOUND");
    }
    if (prev.status === "VOIDED") {
      throw new ConflictError("Expense is already voided", "EXPENSE_ALREADY_VOIDED");
    }

    const [next] = await tx
      .update(expenses)
      .set({
        status: "VOIDED",
        voidReason: input.reason,
        voidedBy: actorUserId,
        voidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(expenses.id, expenseId))
      .returning();

    return { existing: prev, updated: next! };
  });

  await recordAuditLog({
    actorId: actorUserId,
    action: "EXPENSE_VOIDED",
    entityType: "expense",
    entityId: expenseId,
    beforeState: existing,
    afterState: updated,
    req,
  });

  return updated;
}
