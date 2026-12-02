import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { requireIdempotencyHeader } from "../../middleware/idempotency.js";
import { uploadAttachmentsMiddleware } from "../../middleware/uploadMiddleware.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  addSupplierPaymentAttachmentsHandler,
  createSupplierPaymentHandler,
  downloadSupplierPaymentAttachmentHandler,
  getSupplierPaymentHandler,
  listSupplierPaymentsHandler,
  voidSupplierPaymentHandler,
} from "./supplierPayments.controller.js";
import {
  createSupplierPaymentSchema,
  listSupplierPaymentsQuerySchema,
  supplierPaymentAttachmentParamsSchema,
  supplierPaymentIdParamsSchema,
  voidSupplierPaymentSchema,
} from "./supplierPayments.schema.js";

export const supplierPaymentsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/supplier-payments",
  tags: ["Supplier Payments"],
  summary: "List supplier payment vouchers",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listSupplierPaymentsQuerySchema },
  responses: {
    200: {
      description: "Paginated supplier payment vouchers",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/supplier-payments",
  tags: ["Supplier Payments"],
  summary: "Generate ONE supplier payment voucher settling 1 or MULTIPLE purchase receives",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    body: { required: true, content: { "application/json": { schema: createSupplierPaymentSchema } } },
  },
  responses: { 201: { description: "Supplier payment voucher created" } },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/supplier-payments/{paymentId}",
  tags: ["Supplier Payments"],
  summary: "Get supplier payment voucher with allocated receives",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: supplierPaymentIdParamsSchema },
  responses: { 200: { description: "Voucher details" } },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/supplier-payments/{paymentId}/void",
  tags: ["Supplier Payments"],
  summary: "Void a supplier payment voucher and restore purchase receive dues",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: supplierPaymentIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: voidSupplierPaymentSchema } } },
  },
  responses: { 200: { description: "Voucher voided" } },
});

supplierPaymentsRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ query: listSupplierPaymentsQuerySchema }),
  asyncHandler(listSupplierPaymentsHandler),
);

supplierPaymentsRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_PAY_SUPPLIER),
  requireIdempotencyHeader,
  validateRequest({ body: createSupplierPaymentSchema }),
  asyncHandler(createSupplierPaymentHandler),
);

supplierPaymentsRouter.get(
  "/:paymentId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ params: supplierPaymentIdParamsSchema }),
  asyncHandler(getSupplierPaymentHandler),
);

supplierPaymentsRouter.post(
  "/:paymentId/void",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_VOID),
  validateRequest({ params: supplierPaymentIdParamsSchema, body: voidSupplierPaymentSchema }),
  asyncHandler(voidSupplierPaymentHandler),
);

supplierPaymentsRouter.post(
  "/:paymentId/attachments",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_PAY_SUPPLIER),
  validateRequest({ params: supplierPaymentIdParamsSchema }),
  uploadAttachmentsMiddleware,
  asyncHandler(addSupplierPaymentAttachmentsHandler),
);

supplierPaymentsRouter.get(
  "/:paymentId/attachments/:attachmentId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PAYMENTS_READ),
  validateRequest({ params: supplierPaymentAttachmentParamsSchema }),
  asyncHandler(downloadSupplierPaymentAttachmentHandler),
);
