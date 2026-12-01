import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createRoleHandler,
  deleteRoleHandler,
  listRolesHandler,
  updateRolePermissionsHandler,
} from "./roles.controller.js";
import {
  createRoleSchema,
  roleIdParamsSchema,
  updateRolePermissionsSchema,
} from "./roles.schema.js";

export const rolesRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/roles",
  tags: ["Roles"],
  summary: "List roles, assigned permissions, and full permission catalog",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  responses: {
    200: {
      description: "Roles and permission catalog",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.any() }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "patch",
  path: "/api/v1/roles/{roleId}/permissions",
  tags: ["Roles"],
  summary: "Update base permissions for MANAGER or STAFF roles",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: roleIdParamsSchema,
    body: {
      required: true,
      content: { "application/json": { schema: updateRolePermissionsSchema } },
    },
  },
  responses: {
    200: { description: "Role permissions updated" },
  },
});

rolesRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.ROLES_READ),
  asyncHandler(listRolesHandler),
);

rolesRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.ROLES_UPDATE),
  validateRequest({ body: createRoleSchema }),
  asyncHandler(createRoleHandler),
);

rolesRouter.patch(
  "/:roleId/permissions",
  authenticateMiddleware,
  authorize(PERMISSIONS.ROLES_UPDATE),
  validateRequest({ params: roleIdParamsSchema, body: updateRolePermissionsSchema }),
  asyncHandler(updateRolePermissionsHandler),
);

rolesRouter.delete(
  "/:roleId",
  authenticateMiddleware,
  authorize(PERMISSIONS.ROLES_UPDATE),
  validateRequest({ params: roleIdParamsSchema }),
  asyncHandler(deleteRoleHandler),
);
