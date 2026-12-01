import { Router } from "express";
import { z } from "zod";
import { checkDatabaseHealth } from "../../config/database.js";
import { openApiRegistry } from "../../config/swagger.js";
import { asyncHandler } from "../../common/http/asyncHandler.js";

export const healthRouter = Router();

openApiRegistry.registerPath({
  method: "get",
  path: "/api/v1/health",
  tags: ["Health"],
  summary: "Check API and PostgreSQL readiness",
  responses: {
    200: {
      description: "Service healthy",
      content: {
        "application/json": {
          schema: z.object({
            success: z.literal(true),
            data: z.object({
              status: z.enum(["ok", "degraded"]),
              database: z.enum(["up", "down"]),
              timestamp: z.string(),
            }),
          }),
        },
      },
    },
  },
});

healthRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const dbUp = await checkDatabaseHealth();
    const statusCode = dbUp ? 200 : 503;
    res.status(statusCode).json({
      success: dbUp,
      data: {
        status: dbUp ? "ok" : "degraded",
        database: dbUp ? "up" : "down",
        timestamp: new Date().toISOString(),
      },
    });
  }),
);
