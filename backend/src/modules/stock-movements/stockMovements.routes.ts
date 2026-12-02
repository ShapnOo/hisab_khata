import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  adjustStockHandler,
  listStockMovementsHandler,
} from "./stockMovements.controller.js";
import {
  adjustStockSchema,
  listStockMovementsQuerySchema,
} from "./stockMovements.schema.js";

export const stockMovementsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/stock-movements",
  tags: ["Inventory"],
  summary: "List immutable stock movement ledger entries",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listStockMovementsQuerySchema },
  responses: {
    200: {
      description: "Paginated stock movements",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

stockMovementsRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.INVENTORY_READ),
  validateRequest({ query: listStockMovementsQuerySchema }),
  asyncHandler(listStockMovementsHandler),
);

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/stock-movements/adjust",
  tags: ["Inventory"],
  summary: "Add opening stock or record manual stock adjustment (damage, wastage, correction)",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    body: { required: true, content: { "application/json": { schema: adjustStockSchema } } },
  },
  responses: { 201: { description: "Stock adjusted" } },
});

stockMovementsRouter.post(
  "/adjust",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_UPDATE),
  validateRequest({ body: adjustStockSchema }),
  asyncHandler(adjustStockHandler),
);
