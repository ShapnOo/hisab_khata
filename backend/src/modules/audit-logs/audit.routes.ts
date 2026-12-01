import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { getAuditLogsHandler } from "./audit.controller.js";
import { auditLogsQuerySchema } from "./audit.schema.js";

export const auditLogsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/audit-logs",
  tags: ["Audit Logs"],
  summary: "List immutable security and operational audit logs (Owner only)",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    query: auditLogsQuerySchema,
  },
  responses: {
    200: {
      description: "Paginated audit log entries",
      content: {
        "application/json": {
          schema: z.object({ success: z.literal(true), data: z.array(z.any()) }),
        },
      },
    },
    403: { description: "Insufficient permissions" },
  },
});

auditLogsRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.AUDIT_READ),
  validateRequest({ query: auditLogsQuerySchema }),
  asyncHandler(getAuditLogsHandler),
);
