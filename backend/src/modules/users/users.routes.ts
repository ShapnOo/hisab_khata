import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  createUserHandler,
  listUsersHandler,
  setUserPermissionsHandler,
  updateUserHandler,
} from "./users.controller.js";
import {
  createUserSchema,
  listUsersQuerySchema,
  setUserPermissionOverridesSchema,
  updateUserSchema,
  userIdParamsSchema,
} from "./users.schema.js";

export const usersRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/users",
  tags: ["Users"],
  summary: "List system users (Owner)",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: { query: listUsersQuerySchema },
  responses: {
    200: {
      description: "Paginated user list",
      content: { "application/json": { schema: z.object({ success: z.literal(true), data: z.array(z.any()) }) } },
    },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/users",
  tags: ["Users"],
  summary: "Create a new Manager, Staff, or Owner account",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    body: { required: true, content: { "application/json": { schema: createUserSchema } } },
  },
  responses: {
    201: { description: "User created" },
    409: { description: "Email already exists" },
  },
});

openApiRegistry.registerPath({
  method: "patch",
  path: "/api/v1/users/{userId}",
  tags: ["Users"],
  summary: "Update user role, profile, or active status (disabling revokes active sessions)",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: userIdParamsSchema,
    body: { required: true, content: { "application/json": { schema: updateUserSchema } } },
  },
  responses: {
    200: { description: "User updated" },
  },
});

openApiRegistry.registerPath({
  method: "put",
  path: "/api/v1/users/{userId}/permissions",
  tags: ["Users"],
  summary: "Configure per-user permission overrides (GRANT / REVOKE)",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    params: userIdParamsSchema,
    body: {
      required: true,
      content: { "application/json": { schema: setUserPermissionOverridesSchema } },
    },
  },
  responses: {
    200: { description: "Overrides updated" },
  },
});

usersRouter.get(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.USERS_READ),
  validateRequest({ query: listUsersQuerySchema }),
  asyncHandler(listUsersHandler),
);

usersRouter.post(
  "/",
  authenticateMiddleware,
  authorize(PERMISSIONS.USERS_CREATE),
  validateRequest({ body: createUserSchema }),
  asyncHandler(createUserHandler),
);

usersRouter.patch(
  "/:userId",
  authenticateMiddleware,
  authorize(PERMISSIONS.USERS_UPDATE),
  validateRequest({ params: userIdParamsSchema, body: updateUserSchema }),
  asyncHandler(updateUserHandler),
);

usersRouter.put(
  "/:userId/permissions",
  authenticateMiddleware,
  authorize(PERMISSIONS.USERS_MANAGE_PERMISSIONS),
  validateRequest({ params: userIdParamsSchema, body: setUserPermissionOverridesSchema }),
  asyncHandler(setUserPermissionsHandler),
);
