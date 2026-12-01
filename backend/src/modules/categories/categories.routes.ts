import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createCategoryHandler,
  deleteCategoryHandler,
  listCategoriesHandler,
  updateCategoryHandler,
} from "./categories.controller.js";
import {
  categoryIdParamsSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from "./categories.schema.js";

export const categoriesRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/categories",
  tags: ["Categories"],
  summary: "List product categories",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listCategoriesQuerySchema },
  responses: {
    200: {
      description: "Paginated categories",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/categories",
  tags: ["Categories"],
  summary: "Create a product category",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { body: { required: true, content: { "application/json": { schema: createCategorySchema } } } },
  responses: { 201: { description: "Category created" } },
});

openApiRegistry.registerPath({
  method: "patch",
  path: "/api/v1/categories/{categoryId}",
  tags: ["Categories"],
  summary: "Update a product category or subcategory",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: categoryIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: updateCategorySchema } } },
  },
  responses: { 200: { description: "Category updated" } },
});

openApiRegistry.registerPath({
  method: "delete",
  path: "/api/v1/categories/{categoryId}",
  tags: ["Categories"],
  summary: "Delete a leaf category or subcategory",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { params: categoryIdParamsSchema },
  responses: { 200: { description: "Category deleted" } },
});

categoriesRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_READ),
  validateRequest({ query: listCategoriesQuerySchema }),
  asyncHandler(listCategoriesHandler),
);

categoriesRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_CREATE),
  validateRequest({ body: createCategorySchema }),
  asyncHandler(createCategoryHandler),
);

categoriesRouter.patch(
  "/:categoryId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_UPDATE),
  validateRequest({ params: categoryIdParamsSchema, body: updateCategorySchema }),
  asyncHandler(updateCategoryHandler),
);

categoriesRouter.delete(
  "/:categoryId",
  authenticateMiddleware,
  authorize(PERMISSIONS.PRODUCTS_UPDATE),
  validateRequest({ params: categoryIdParamsSchema }),
  asyncHandler(deleteCategoryHandler),
);
