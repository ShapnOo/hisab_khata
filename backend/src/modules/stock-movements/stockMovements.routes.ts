import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { listStockMovementsHandler } from "./stockMovements.controller.js";
import { listStockMovementsQuerySchema } from "./stockMovements.schema.js";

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
