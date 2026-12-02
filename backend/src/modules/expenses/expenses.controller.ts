import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateExpenseInput,
  ListExpensesQuery,
  VoidExpenseInput,
} from "./expenses.schema.js";
import { createExpense, listExpenses, voidExpense } from "./expenses.service.js";

export async function listExpensesHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListExpensesQuery;
  const result = await listExpenses(query);
  sendSuccess(res, { items: result.items, summary: result.summary }, 200, result.meta);
}

export async function createExpenseHandler(req: Request, res: Response): Promise<void> {
  const body = req.body as CreateExpenseInput;
  const created = await createExpense(body, req.auth!.userId, req);
  sendSuccess(res, created, 201);
}

export async function voidExpenseHandler(req: Request, res: Response): Promise<void> {
  const { expenseId } = req.params as { expenseId: string };
  const body = req.body as VoidExpenseInput;
  const updated = await voidExpense(expenseId, body, req.auth!.userId, req);
  sendSuccess(res, updated);
}
