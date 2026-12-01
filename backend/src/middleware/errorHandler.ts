import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AppError } from "../common/errors/AppError.js";

interface PgErrorShape {
  code?: string;
  detail?: string;
  constraint?: string;
}

function isPgError(err: unknown): err is PgErrorShape {
  return typeof err === "object" && err !== null && "code" in err;
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `Cannot ${req.method} ${req.path}`,
      requestId: req.requestId,
    },
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        requestId: req.requestId,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: err.flatten(),
        requestId: req.requestId,
      },
    });
    return;
  }

  // Handle malformed JSON body from express.json()
  if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type?: string }).type === "entity.parse.failed"
  ) {
    res.status(400).json({
      success: false,
      error: {
        code: "MALFORMED_JSON",
        message: "Malformed JSON request payload",
        requestId: req.requestId,
      },
    });
    return;
  }

  if (isPgError(err)) {
    if (err.code === "23505") {
      res.status(409).json({
        success: false,
        error: {
          code: "DUPLICATE_RESOURCE",
          message: "A record with this unique value already exists",
          requestId: req.requestId,
        },
      });
      return;
    }

    if (err.code === "23503") {
      res.status(400).json({
        success: false,
        error: {
          code: "INVALID_REFERENCE",
          message: "Referenced resource does not exist",
          requestId: req.requestId,
        },
      });
      return;
    }

    if (err.code === "23514") {
      res.status(422).json({
        success: false,
        error: {
          code: "CONSTRAINT_VIOLATION",
          message: "Operation violates data integrity rules",
          requestId: req.requestId,
        },
      });
      return;
    }
  }

  logger.error({ err, requestId: req.requestId, path: req.path }, "Unhandled server error");

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: env.isProduction
        ? "An unexpected internal error occurred"
        : err instanceof Error
          ? err.message
          : "Unexpected error",
      requestId: req.requestId,
    },
  });
}
