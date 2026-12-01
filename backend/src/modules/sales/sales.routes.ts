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
  createSaleHandler,
  getSaleHandler,
  listSalesHandler,
  returnSaleHandler,
  voidSaleHandler,
} from "./sales.controller.js";
import {
  createSaleSchema,
  listSalesQuerySchema,
  returnSaleSchema,
  saleIdParamsSchema,
  voidSaleSchema,
} from "./sales.schema.js";

export const salesRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/sales",
  tags: ["Sales & POS"],
  summary: "List dual-mode (Single & Wholesale) sales invoices",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listSalesQuerySchema },
  responses: {
    200: {
      description: "Paginated sales invoices",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/sales",
  tags: ["Sales & POS"],
  summary: "Create a Dual-Mode POS sale (Single or Wholesale with manual price override & Baki) with Idempotency-Key",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: createSaleSchema } },
    },
  },
  responses: { 201: { description: "Sales invoice created" } },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/sales/{saleId}",
  tags: ["Sales & POS"],
  summary: "Get sales invoice line items and linked Baki/payment receipts",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: saleIdParamsSchema },
  responses: { 200: { description: "Sales invoice detail" } },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/sales/{saleId}/void",
  tags: ["Sales & POS"],
  summary: "Void a sales invoice and restore inventory & customer Baki due",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: saleIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: voidSaleSchema } } },
  },
  responses: { 200: { description: "Sales invoice voided" } },
});

salesRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.SALES_READ),
  validateRequest({ query: listSalesQuerySchema }),
  asyncHandler(listSalesHandler),
);

salesRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.SALES_CREATE),
  requireIdempotencyHeader,
  validateRequest({ body: createSaleSchema }),
  asyncHandler(createSaleHandler),
);

salesRouter.get(
  "/:saleId",
  authenticateMiddleware,
  authorize(PERMISSIONS.SALES_READ),
  validateRequest({ params: saleIdParamsSchema }),
  asyncHandler(getSaleHandler),
);

salesRouter.post(
  "/:saleId/void",
  authenticateMiddleware,
  authorize(PERMISSIONS.SALES_VOID),
  validateRequest({ params: saleIdParamsSchema, body: voidSaleSchema }),
  asyncHandler(voidSaleHandler),
);

salesRouter.post(
  "/:saleId/return",
  authenticateMiddleware,
  authorize(PERMISSIONS.SALES_CREATE),
  requireIdempotencyHeader,
  validateRequest({ params: saleIdParamsSchema, body: returnSaleSchema }),
  asyncHandler(returnSaleHandler),
);
