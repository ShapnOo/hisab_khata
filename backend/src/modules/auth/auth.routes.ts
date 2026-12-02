import { Router } from "express";
import { z } from "zod";
import { openApiRegistry } from "../../config/swagger.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";
import { authenticateMiddleware } from "../../middleware/authenticate.js";
import {
  loginRateLimitMiddleware,
  refreshRateLimitMiddleware,
} from "../../middleware/rateLimiter.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  refreshHandler,
} from "./auth.controller.js";
import { changePasswordSchema, loginSchema } from "./auth.schema.js";

export const authRouter = Router();

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/auth/login",
  tags: ["Auth"],
  summary: "Authenticate with email and password (issues Bearer JWT + HttpOnly cookies)",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: loginSchema } },
    },
  },
  responses: {
    200: {
      description: "Authenticated session created",
      content: {
        "application/json": {
          schema: z.object({
            success: z.literal(true),
            data: z.object({
              user: z.any(),
              accessToken: z.string(),
              tokenType: z.literal("Bearer"),
              expiresIn: z.number(),
            }),
          }),
        },
      },
    },
    401: { description: "Invalid credentials" },
    423: { description: "Account locked due to repeated failures" },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/auth/refresh",
  tags: ["Auth"],
  summary: "Rotate HttpOnly refresh token and issue a new JWT access token",
  security: [{ CookieAuth: [] }],
  responses: {
    200: { description: "Session rotated" },
    401: { description: "Missing, expired, invalid, or reused refresh token" },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/auth/logout",
  tags: ["Auth"],
  summary: "Revoke active session and blacklist current JWT access token",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  responses: {
    204: { description: "Logged out" },
  },
});

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/auth/me",
  tags: ["Auth"],
  summary: "Get current authenticated user profile and effective permissions",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  responses: {
    200: { description: "User profile and resolved permissions" },
  },
});

openApiRegistry.registerPath({
  method: "post",
  path: "/api/v1/auth/change-password",
  tags: ["Auth"],
  summary: "Change current user password and revoke other active sessions",
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: changePasswordSchema } },
    },
  },
  responses: {
    200: { description: "Password updated" },
  },
});

authRouter.post(
  "/login",
  loginRateLimitMiddleware,
  validateRequest({ body: loginSchema }),
  asyncHandler(loginHandler),
);

authRouter.post("/refresh", refreshRateLimitMiddleware, asyncHandler(refreshHandler));

authRouter.post("/logout", authenticateMiddleware, asyncHandler(logoutHandler));

authRouter.get("/me", authenticateMiddleware, asyncHandler(meHandler));

authRouter.post(
  "/change-password",
  authenticateMiddleware,
  validateRequest({ body: changePasswordSchema }),
  asyncHandler(changePasswordHandler),
);
