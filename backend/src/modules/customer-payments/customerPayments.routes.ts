import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { requireIdempotencyHeader } from "../../middleware/idempotency.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createCustomerPaymentHandler,
  getCustomerPaymentHandler,
  listCustomerPaymentsHandler,
  voidCustomerPaymentHandler,
} from "./customerPayments.controller.js";
import {
  createCustomerPaymentSchema,
  customerPaymentIdParamsSchema,
  listCustomerPaymentsQuerySchema,
  voidCustomerPaymentSchema,
} from "./customerPayments.schema.js";

export const customerPaymentsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/customer-payments",
  tags: ["Customer Baki Collections"],
  summary: "List customer Baki collection receipts",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listCustomerPaymentsQuerySchema },
  responses: {
    200: {
      description: "Paginated customer Baki receipts",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/customer-payments",
  tags: ["Customer Baki Collections"],
  summary: "Collect customer Baki (opening/general due and/or multiple sales invoices) with Idempotency-Key",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: createCustomerPaymentSchema } },
    },
  },
  responses: { 201: { description: "Baki receipt generated" } },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/customer-payments/{paymentId}",
  tags: ["Customer Baki Collections"],
  summary: "Get customer Baki receipt details and invoice allocations",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: customerPaymentIdParamsSchema },
  responses: { 200: { description: "Baki receipt details" } },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/customer-payments/{paymentId}/void",
  tags: ["Customer Baki Collections"],
  summary: "Void a customer Baki collection receipt and restore customer/invoice dues",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: customerPaymentIdParamsSchema,
    body: {
      required: true,
      content: { "application/json": { schema: voidCustomerPaymentSchema } },
    },
  },
  responses: { 200: { description: "Baki receipt voided" } },
});

customerPaymentsRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ query: listCustomerPaymentsQuerySchema }),
  asyncHandler(listCustomerPaymentsHandler),
);

customerPaymentsRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_COLLECT),
  requireIdempotencyHeader,
  validateRequest({ body: createCustomerPaymentSchema }),
  asyncHandler(createCustomerPaymentHandler),
);

customerPaymentsRouter.get(
  "/:paymentId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ params: customerPaymentIdParamsSchema }),
  asyncHandler(getCustomerPaymentHandler),
);

customerPaymentsRouter.post(
  "/:paymentId/void",
  authenticateMiddleware,
  authorize(PERMISSIONS.SALES_VOID),
  validateRequest({ params: customerPaymentIdParamsSchema, body: voidCustomerPaymentSchema }),
  asyncHandler(voidCustomerPaymentHandler),
);
