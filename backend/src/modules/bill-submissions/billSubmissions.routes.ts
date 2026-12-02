import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createBillSubmissionHandler,
  getBillSubmissionHandler,
  listBillSubmissionsHandler,
  updateBillSubmissionStatusHandler,
  voidBillSubmissionHandler,
} from "./billSubmissions.controller.js";
import {
  billSubmissionIdParamsSchema,
  createBillSubmissionSchema,
  listBillSubmissionsQuerySchema,
  updateBillSubmissionStatusSchema,
  voidBillSubmissionSchema,
} from "./billSubmissions.schema.js";

export const billSubmissionsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/bill-submissions",
  tags: ["Bill Submissions"],
  summary: "List combined supplier stock-in bill submissions for accounts",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listBillSubmissionsQuerySchema },
  responses: {
    200: {
      description: "Paginated bill submissions",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

billSubmissionsRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_READ),
  validateRequest({ query: listBillSubmissionsQuerySchema }),
  asyncHandler(listBillSubmissionsHandler),
);

billSubmissionsRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_CREATE),
  validateRequest({ body: createBillSubmissionSchema }),
  asyncHandler(createBillSubmissionHandler),
);

billSubmissionsRouter.get(
  "/:submissionId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_READ),
  validateRequest({ params: billSubmissionIdParamsSchema }),
  asyncHandler(getBillSubmissionHandler),
);

billSubmissionsRouter.patch(
  "/:submissionId/status",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_CREATE),
  validateRequest({ params: billSubmissionIdParamsSchema, body: updateBillSubmissionStatusSchema }),
  asyncHandler(updateBillSubmissionStatusHandler),
);

billSubmissionsRouter.post(
  "/:submissionId/void",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_VOID),
  validateRequest({ params: billSubmissionIdParamsSchema, body: voidBillSubmissionSchema }),
  asyncHandler(voidBillSubmissionHandler),
);
