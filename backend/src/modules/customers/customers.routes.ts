import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createCustomerHandler,
  getCustomerLedgerHandler,
  listCustomersHandler,
  updateCustomerHandler,
} from "./customers.controller.js";
import {
  createCustomerSchema,
  customerIdParamsSchema,
  customerLedgerQuerySchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from "./customers.schema.js";

export const customersRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/customers",
  tags: ["Customers"],
  summary: "List customers and Baki balances",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listCustomersQuerySchema },
  responses: {
    200: {
      description: "Paginated customer directory",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/customers",
  tags: ["Customers"],
  summary: "Create a customer with optional credit limit and opening Baki due",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { body: { required: true, content: { "application/json": { schema: createCustomerSchema } } } },
  responses: { 201: { description: "Customer created" } },
});

openApiRegistry.registerPath({
  method: "patch",
  path: "/api/v1/customers/{customerId}",
  tags: ["Customers"],
  summary: "Update customer profile or credit limit",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: customerIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: updateCustomerSchema } } },
  },
  responses: { 200: { description: "Customer updated" } },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/customers/{customerId}/ledger",
  tags: ["Customers"],
  summary: "Get customer Khata Baki ledger including unpaid invoices and collection receipts",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: customerIdParamsSchema },
  responses: { 200: { description: "Customer ledger details" } },
});

customersRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.CUSTOMERS_READ),
  validateRequest({ query: listCustomersQuerySchema }),
  asyncHandler(listCustomersHandler),
);

customersRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.CUSTOMERS_WRITE),
  validateRequest({ body: createCustomerSchema }),
  asyncHandler(createCustomerHandler),
);

customersRouter.patch(
  "/:customerId",
  authenticateMiddleware,
  authorize(PERMISSIONS.CUSTOMERS_WRITE),
  validateRequest({ params: customerIdParamsSchema, body: updateCustomerSchema }),
  asyncHandler(updateCustomerHandler),
);

customersRouter.get(
  "/:customerId/ledger",
  authenticateMiddleware,
  authorize(PERMISSIONS.CUSTOMERS_READ),
  validateRequest({ params: customerIdParamsSchema, query: customerLedgerQuerySchema }),
  asyncHandler(getCustomerLedgerHandler),
);
