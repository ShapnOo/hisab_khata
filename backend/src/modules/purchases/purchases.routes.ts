import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { BadRequestError } from "../../common/errors/AppError.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { requireIdempotencyHeader } from "../../middleware/idempotency.js";
import { uploadAttachmentsMiddleware } from "../../middleware/uploadMiddleware.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  addPurchaseAttachmentsHandler,
  createPurchaseHandler,
  deletePurchaseAttachmentHandler,
  downloadPurchaseAttachmentHandler,
  getPurchaseHandler,
  listPurchasesHandler,
  returnPurchaseHandler,
  voidPurchaseHandler,
} from "./purchases.controller.js";
import {
  attachmentParamsSchema,
  createPurchaseSchema,
  listPurchasesQuerySchema,
  purchaseIdParamsSchema,
  returnPurchaseSchema,
  voidPurchaseSchema,
} from "./purchases.schema.js";

function parseMultipartPayload(req: Request, _res: Response, next: NextFunction): void {
  if (
    req.is("multipart/form-data") &&
    typeof req.body === "object" &&
    req.body !== null &&
    typeof (req.body as { payload?: unknown }).payload === "string"
  ) {
    try {
      req.body = JSON.parse((req.body as { payload: string }).payload);
    } catch {
      next(new BadRequestError("Malformed JSON in multipart payload field", "MALFORMED_PAYLOAD"));
      return;
    }
  }
  next();
}

export const purchasesRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/purchases",
  tags: ["Purchases (Stock-In)"],
  summary: "List stock-in purchase receives",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listPurchasesQuerySchema },
  responses: {
    200: {
      description: "Paginated purchases",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/purchases",
  tags: ["Purchases (Stock-In)"],
  summary: "Record multi-item stock-in purchase with optional attachments and Idempotency-Key",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { body: { required: true, content: { "application/json": { schema: createPurchaseSchema } } } },
  responses: { 201: { description: "Stock-in receive created" } },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/purchases/{purchaseId}",
  tags: ["Purchases (Stock-In)"],
  summary: "Get purchase receive details, items, attachments, and settled payments",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: purchaseIdParamsSchema },
  responses: { 200: { description: "Purchase details" } },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/purchases/{purchaseId}/attachments",
  tags: ["Purchases (Stock-In)"],
  summary: "Upload additional challan/memo attachments to a purchase receive",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: purchaseIdParamsSchema },
  responses: { 201: { description: "Attachments uploaded" } },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/purchases/{purchaseId}/attachments/{attachmentId}",
  tags: ["Purchases (Stock-In)"],
  summary: "Download a sanitized purchase attachment securely",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: attachmentParamsSchema },
  responses: { 200: { description: "Binary attachment stream" } },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/purchases/{purchaseId}/void",
  tags: ["Purchases (Stock-In)"],
  summary: "Void a purchase receive and reverse stock/payable",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: purchaseIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: voidPurchaseSchema } } },
  },
  responses: { 200: { description: "Purchase voided" } },
});

purchasesRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_READ),
  validateRequest({ query: listPurchasesQuerySchema }),
  asyncHandler(listPurchasesHandler),
);

purchasesRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_CREATE),
  requireIdempotencyHeader,
  uploadAttachmentsMiddleware("attachments"),
  parseMultipartPayload,
  validateRequest({ body: createPurchaseSchema }),
  asyncHandler(createPurchaseHandler),
);

purchasesRouter.get(
  "/:purchaseId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_READ),
  validateRequest({ params: purchaseIdParamsSchema }),
  asyncHandler(getPurchaseHandler),
);

purchasesRouter.post(
  "/:purchaseId/attachments",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_UPDATE),
  requireIdempotencyHeader,
  uploadAttachmentsMiddleware("attachments"),
  validateRequest({ params: purchaseIdParamsSchema }),
  asyncHandler(addPurchaseAttachmentsHandler),
);

purchasesRouter.get(
  "/:purchaseId/attachments/:attachmentId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_READ),
  validateRequest({ params: attachmentParamsSchema }),
  asyncHandler(downloadPurchaseAttachmentHandler),
);

purchasesRouter.delete(
  "/:purchaseId/attachments/:attachmentId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_UPDATE),
  validateRequest({ params: attachmentParamsSchema }),
  asyncHandler(deletePurchaseAttachmentHandler),
);

purchasesRouter.post(
  "/:purchaseId/void",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_VOID),
  validateRequest({ params: purchaseIdParamsSchema, body: voidPurchaseSchema }),
  asyncHandler(voidPurchaseHandler),
);

purchasesRouter.post(
  "/:purchaseId/return",
  authenticateMiddleware,
  authorize(PERMISSIONS.PURCHASES_UPDATE),
  requireIdempotencyHeader,
  validateRequest({ params: purchaseIdParamsSchema, body: returnPurchaseSchema }),
  asyncHandler(returnPurchaseHandler),
);
