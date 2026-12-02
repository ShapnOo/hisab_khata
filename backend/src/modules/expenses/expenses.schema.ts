import { z } from "zod";

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salary",
  "Utilities",
  "Transport",
  "Maintenance",
  "Supplies",
  "Marketing",
  "Other",
] as const;

export const createExpenseSchema = z
  .object({
    expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expense date must be YYYY-MM-DD"),
    category: z.string().trim().min(2).max(80),
    title: z.string().trim().min(2).max(160),
    amount: z.coerce.number().positive("Amount must be greater than zero"),
    paymentMethod: z.enum(["CASH", "BANK", "BKASH", "NAGAD", "CARD", "OTHER"]),
    referenceNo: z.string().trim().max(80).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export const listExpensesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().max(120).optional(),
    category: z.string().trim().max(80).optional(),
    status: z.enum(["COMPLETED", "VOIDED"]).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const expenseIdParamsSchema = z
  .object({
    expenseId: z.string().uuid(),
  })
  .strict();

export const voidExpenseSchema = z
  .object({
    reason: z.string().trim().min(3, "Void reason must be at least 3 characters").max(500),
  })
  .strict();

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;
export type VoidExpenseInput = z.infer<typeof voidExpenseSchema>;
