import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { and, eq } from "drizzle-orm";
import { db } from "../config/database.js";
import { BadRequestError, ConflictError, UnauthorizedError } from "../common/errors/AppError.js";
import { sha256Hex } from "../common/utils/crypto.js";
import { idempotencyKeys } from "../db/schema/index.js";

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function extractIdempotencyRequest(req: Request): {
  userId: string;
  key: string;
  method: string;
  path: string;
  requestHash: string;
} {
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
    ? req.files.map((f) => ({
        name: f.originalname,
        size: f.size,
        sha256: f.buffer ? crypto.createHash("sha256").update(f.buffer).digest("hex") : undefined,
      }))
    : [];
  const requestHash = sha256Hex(JSON.stringify({ body: req.body ?? {}, files: filesSummary }));

  return {
    userId: req.auth.userId,
    key,
    method: req.method.toUpperCase(),
    path: req.baseUrl + req.path,
    requestHash,
  };
}

export async function claimIdempotencyInTx(
  tx: DbTx,
  req: Request,
): Promise<{
  recordId?: string;
  cached?: { statusCode: number; responseBody: unknown };
}> {
  const { userId, key, method, path, requestHash } = extractIdempotencyRequest(req);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const inserted = await tx
    .insert(idempotencyKeys)
    .values({
      userId,
      key,
      method,
      path,
      requestHash,
      statusCode: 0,
      responseBody: {},
      expiresAt,
    })
    .onConflictDoNothing()
    .returning({ id: idempotencyKeys.id });

  if (inserted[0]) {
    return { recordId: inserted[0].id };
  }

  // Row already exists — lock FOR UPDATE so any concurrent in-flight transaction finishes first
  const existingRows = await tx
    .select()
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.userId, userId),
        eq(idempotencyKeys.key, key),
        eq(idempotencyKeys.method, method),
        eq(idempotencyKeys.path, path),
      ),
    )
    .for("update")
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new ConflictError("Idempotency lock conflict; please retry", "IDEMPOTENCY_CONFLICT");
  }

  if (existing.expiresAt <= now) {
    await tx
      .update(idempotencyKeys)
      .set({
        requestHash,
        statusCode: 0,
        responseBody: {},
        expiresAt,
      })
      .where(eq(idempotencyKeys.id, existing.id));
    return { recordId: existing.id };
  }

  if (existing.requestHash !== requestHash) {
    throw new ConflictError(
      "Idempotency-Key already used with a different request payload",
      "IDEMPOTENCY_CONFLICT",
    );
  }

  return {
    cached: {
      statusCode: existing.statusCode,
      responseBody: existing.responseBody,
    },
  };
}

export async function completeIdempotencyInTx(
  tx: DbTx,
  recordId: string,
  statusCode: number,
  responseBody: unknown,
): Promise<void> {
  await tx
    .update(idempotencyKeys)
    .set({
      statusCode,
      responseBody,
    })
    .where(eq(idempotencyKeys.id, recordId));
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
