import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createSupplierHandler,
  getSupplierLedgerHandler,
  listSuppliersHandler,
  updateSupplierHandler,
} from "./suppliers.controller.js";
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  supplierIdParamsSchema,
  supplierLedgerQuerySchema,
  updateSupplierSchema,
} from "./suppliers.schema.js";

export const suppliersRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/suppliers",
  tags: ["Suppliers"],
  summary: "List suppliers and payable balances",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listSuppliersQuerySchema },
  responses: {
    200: {
      description: "Paginated suppliers",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/suppliers",
  tags: ["Suppliers"],
  summary: "Create a supplier",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { body: { required: true, content: { "application/json": { schema: createSupplierSchema } } } },
  responses: { 201: { description: "Supplier created" } },
});

openApiRegistry.registerPath({
  method: "patch",
  path: "/api/v1/suppliers/{supplierId}",
  tags: ["Suppliers"],
  summary: "Update supplier profile",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: supplierIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: updateSupplierSchema } } },
  },
  responses: { 200: { description: "Supplier updated" } },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/suppliers/{supplierId}/ledger",
  tags: ["Suppliers"],
  summary: "Get supplier Khata ledger including unpaid receives for multi-recv payment",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: supplierIdParamsSchema },
  responses: { 200: { description: "Supplier ledger and unpaid receives" } },
});

suppliersRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.SUPPLIERS_READ),
  validateRequest({ query: listSuppliersQuerySchema }),
  asyncHandler(listSuppliersHandler),
);

suppliersRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.SUPPLIERS_WRITE),
  validateRequest({ body: createSupplierSchema }),
  asyncHandler(createSupplierHandler),
);

suppliersRouter.patch(
  "/:supplierId",
  authenticateMiddleware,
  authorize(PERMISSIONS.SUPPLIERS_WRITE),
  validateRequest({ params: supplierIdParamsSchema, body: updateSupplierSchema }),
  asyncHandler(updateSupplierHandler),
);

suppliersRouter.get(
  "/:supplierId/ledger",
  authenticateMiddleware,
  authorize(PERMISSIONS.SUPPLIERS_READ),
  validateRequest({ params: supplierIdParamsSchema, query: supplierLedgerQuerySchema }),
  asyncHandler(getSupplierLedgerHandler),
);
