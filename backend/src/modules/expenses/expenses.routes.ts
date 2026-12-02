import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createExpenseHandler,
  listExpensesHandler,
  voidExpenseHandler,
} from "./expenses.controller.js";
import {
  createExpenseSchema,
  expenseIdParamsSchema,
  listExpensesQuerySchema,
  voidExpenseSchema,
} from "./expenses.schema.js";

export const expensesRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/expenses",
  tags: ["Expenses"],
  summary: "List operating expenses with category and date-range filters",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listExpensesQuerySchema },
  responses: {
    200: {
      description: "Paginated expenses list",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/expenses",
  tags: ["Expenses"],
  summary: "Record an operating expense",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    body: { required: true, content: { "application/json": { schema: createExpenseSchema } } },
  },
  responses: { 201: { description: "Expense recorded" } },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/expenses/{expenseId}/void",
  tags: ["Expenses"],
  summary: "Void an operating expense",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: expenseIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: voidExpenseSchema } } },
  },
  responses: { 200: { description: "Expense voided" } },
});

expensesRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.EXPENSES_READ),
  validateRequest({ query: listExpensesQuerySchema }),
  asyncHandler(listExpensesHandler),
);

expensesRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.EXPENSES_WRITE),
  validateRequest({ body: createExpenseSchema }),
  asyncHandler(createExpenseHandler),
);

expensesRouter.post(
  "/:expenseId/void",
  authenticateMiddleware,
  authorize(PERMISSIONS.EXPENSES_VOID),
  validateRequest({ params: expenseIdParamsSchema, body: voidExpenseSchema }),
  asyncHandler(voidExpenseHandler),
);
