import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  businessReportsHandler,
  dashboardSummaryHandler,
  profitVarianceReportHandler,
} from "./reports.controller.js";
import { profitVarianceQuerySchema } from "./reports.schema.js";

export const reportsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/reports/dashboard",
  tags: ["Reports & Analytics"],
  summary: "Live operational dashboard KPIs for Single/Bulk sales, Stock Value, Baki & Payables",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  responses: {
    200: {
      description: "Live dashboard summary",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.any() }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/reports/profit-variance",
  tags: ["Reports & Analytics"],
  summary: "Gross profit, manual price variance audit, and staff collection summary",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: profitVarianceQuerySchema },
  responses: { 200: { description: "Profit and price variance report" } },
});

reportsRouter.get(
  "/dashboard",
  authenticateMiddleware,
  authorize(PERMISSIONS.REPORTS_DASHBOARD),
  asyncHandler(dashboardSummaryHandler),
);

reportsRouter.get(
  "/profit-variance",
  authenticateMiddleware,
  authorize(PERMISSIONS.REPORTS_VIEW_PROFIT),
  validateRequest({ query: profitVarianceQuerySchema }),
  asyncHandler(profitVarianceReportHandler),
);

reportsRouter.get(
  "/business",
  authenticateMiddleware,
  authorize(PERMISSIONS.REPORTS_VIEW_PROFIT),
  validateRequest({ query: profitVarianceQuerySchema }),
  asyncHandler(businessReportsHandler),
);
