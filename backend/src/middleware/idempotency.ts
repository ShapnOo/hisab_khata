import type { NextFunction, Request, Response } from "express";
import { and, eq, gt } from "drizzle-orm";
import { db } from "../config/database.js";
import { BadRequestError, ConflictError, UnauthorizedError } from "../common/errors/AppError.js";
import { sha256Hex } from "../common/utils/crypto.js";
import { idempotencyKeys } from "../db/schema/index.js";

export async function findIdempotencyReplay(req: Request): Promise<{
  key: string;
  requestHash: string;
  cached?: { statusCode: number; responseBody: unknown };
}> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }

  const rawKey = req.headers["idempotency-key"];
  if (typeof rawKey !== "string" || rawKey.trim().length < 8 || rawKey.trim().length > 120) {
    throw new BadRequestError(
      "A valid Idempotency-Key header (8–120 chars) is required for this operation",
      "MISSING_IDEMPOTENCY_KEY",
    );
  }

  const key = rawKey.trim();
  const filesSummary = Array.isArray(req.files)
    ? req.files.map((f) => ({ name: f.originalname, size: f.size }))
    : [];
  const requestHash = sha256Hex(JSON.stringify({ body: req.body ?? {}, files: filesSummary }));
  const now = new Date();

  const rows = await db
    .select()
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.userId, req.auth.userId),
        eq(idempotencyKeys.key, key),
        eq(idempotencyKeys.method, req.method.toUpperCase()),
        eq(idempotencyKeys.path, req.baseUrl + req.path),
        gt(idempotencyKeys.expiresAt, now),
      ),
    )
    .limit(1);

  const existing = rows[0];
  if (existing) {
    if (existing.requestHash !== requestHash) {
      throw new ConflictError(
        "Idempotency-Key already used with a different request payload",
        "IDEMPOTENCY_CONFLICT",
      );
    }
    return {
      key,
      requestHash,
      cached: {
        statusCode: existing.statusCode,
        responseBody: existing.responseBody,
      },
    };
  }

  return { key, requestHash };
}

export function requireIdempotencyHeader(req: Request, _res: Response, next: NextFunction): void {
  const rawKey = req.headers["idempotency-key"];
  if (typeof rawKey !== "string" || rawKey.trim().length < 8 || rawKey.trim().length > 120) {
    next(
      new BadRequestError(
        "A valid Idempotency-Key header (8–120 chars) is required for this operation",
        "MISSING_IDEMPOTENCY_KEY",
      ),
    );
    return;
  }
  next();
}
