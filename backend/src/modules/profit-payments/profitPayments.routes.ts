import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { uploadAttachmentsMiddleware } from "../../middleware/uploadMiddleware.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  addProfitPaymentAttachmentsHandler,
  createProfitPaymentHandler,
  downloadProfitPaymentAttachmentHandler,
  getProfitPaymentHandler,
  listPayableProfitReceivesHandler,
  listProfitPaymentsHandler,
  voidProfitPaymentHandler,
} from "./profitPayments.controller.js";
import {
  createProfitPaymentSchema,
  listPayableProfitReceivesQuerySchema,
  listProfitPaymentsQuerySchema,
  profitPaymentAttachmentParamsSchema,
  profitPaymentIdParamsSchema,
  voidProfitPaymentSchema,
} from "./profitPayments.schema.js";

export const profitPaymentsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/profit-payments",
  tags: ["Profit Payments"],
  summary: "List multi-challan profit payment vouchers",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listProfitPaymentsQuerySchema },
  responses: {
    200: {
      description: "Paginated profit payment vouchers",
      content: {
        "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) },
      },
    },
  },
});

profitPaymentsRouter.get(
  "/receives",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ query: listPayableProfitReceivesQuerySchema }),
  asyncHandler(listPayableProfitReceivesHandler),
);

profitPaymentsRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ query: listProfitPaymentsQuerySchema }),
  asyncHandler(listProfitPaymentsHandler),
);

profitPaymentsRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_PAY_SUPPLIER),
  validateRequest({ body: createProfitPaymentSchema }),
  asyncHandler(createProfitPaymentHandler),
);

profitPaymentsRouter.get(
  "/:paymentId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ params: profitPaymentIdParamsSchema }),
  asyncHandler(getProfitPaymentHandler),
);

profitPaymentsRouter.post(
  "/:paymentId/void",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_VOID),
  validateRequest({ params: profitPaymentIdParamsSchema, body: voidProfitPaymentSchema }),
  asyncHandler(voidProfitPaymentHandler),
);

profitPaymentsRouter.post(
  "/:paymentId/attachments",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_PAY_SUPPLIER),
  validateRequest({ params: profitPaymentIdParamsSchema }),
  uploadAttachmentsMiddleware,
  asyncHandler(addProfitPaymentAttachmentsHandler),
);

profitPaymentsRouter.get(
  "/:paymentId/attachments/:attachmentId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ params: profitPaymentAttachmentParamsSchema }),
  asyncHandler(downloadProfitPaymentAttachmentHandler),
);
