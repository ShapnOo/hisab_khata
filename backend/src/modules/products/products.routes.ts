import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createProductHandler,
  getProductHandler,
  listProductsHandler,
  updateProductHandler,
} from "./products.controller.js";
import {
  createProductSchema,
  listProductsQuerySchema,
  productIdParamsSchema,
  updateProductSchema,
} from "./products.schema.js";

export const productsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/products",
  tags: ["Products"],
  summary: "List piece-based products with Single & Wholesale suggested rates",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listProductsQuerySchema },
  responses: {
    200: {
      description: "Paginated products (cost fields stripped if user lacks inventory:view_cost)",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/products",
  tags: ["Products"],
  summary: "Create a new product (auto-generates SKU if left blank)",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { body: { required: true, content: { "application/json": { schema: createProductSchema } } } },
  responses: { 201: { description: "Product created" } },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/products/{productId}",
  tags: ["Products"],
  summary: "Get single product details",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: productIdParamsSchema },
  responses: { 200: { description: "Product details" } },
});

openApiRegistry.registerPath({
  method: "patch",
  path: "/api/v1/products/{productId}",
  tags: ["Products"],
  summary: "Update product details and suggested Single/Bulk rates",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: productIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: updateProductSchema } } },
  },
  responses: { 200: { description: "Product updated" } },
});

productsRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_READ),
  validateRequest({ query: listProductsQuerySchema }),
  asyncHandler(listProductsHandler),
);

productsRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_CREATE),
  validateRequest({ body: createProductSchema }),
  asyncHandler(createProductHandler),
);

productsRouter.get(
  "/:productId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_READ),
  validateRequest({ params: productIdParamsSchema }),
  asyncHandler(getProductHandler),
);

productsRouter.patch(
  "/:productId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_UPDATE),
  validateRequest({ params: productIdParamsSchema, body: updateProductSchema }),
  asyncHandler(updateProductHandler),
);
