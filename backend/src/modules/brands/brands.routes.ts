import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createBrandHandler,
  deleteBrandHandler,
  listBrandsHandler,
  updateBrandHandler,
} from "./brands.controller.js";
import {
  brandIdParamsSchema,
  createBrandSchema,
  listBrandsQuerySchema,
  updateBrandSchema,
} from "./brands.schema.js";

export const brandsRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/brands",
  tags: ["Brands"],
  summary: "List product brands",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listBrandsQuerySchema },
  responses: {
    200: {
      description: "Paginated brands",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/brands",
  tags: ["Brands"],
  summary: "Create a product brand",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { body: { required: true, content: { "application/json": { schema: createBrandSchema } } } },
  responses: { 201: { description: "Brand created" } },
});

openApiRegistry.registerPath({
  method: "patch",
  path: "/api/v1/brands/{brandId}",
  tags: ["Brands"],
  summary: "Update a product brand",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: brandIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: updateBrandSchema } } },
  },
  responses: { 200: { description: "Brand updated" } },
});

openApiRegistry.registerPath({
  method: "delete",
  path: "/api/v1/brands/{brandId}",
  tags: ["Brands"],
  summary: "Delete a product brand",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: brandIdParamsSchema },
  responses: { 200: { description: "Brand deleted" } },
});

brandsRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_READ),
  validateRequest({ query: listBrandsQuerySchema }),
  asyncHandler(listBrandsHandler),
);

brandsRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_CREATE),
  validateRequest({ body: createBrandSchema }),
  asyncHandler(createBrandHandler),
);

brandsRouter.patch(
  "/:brandId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_UPDATE),
  validateRequest({ params: brandIdParamsSchema, body: updateBrandSchema }),
  asyncHandler(updateBrandHandler),
);

brandsRouter.delete(
  "/:brandId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_UPDATE),
  validateRequest({ params: brandIdParamsSchema }),
  asyncHandler(deleteBrandHandler),
);
