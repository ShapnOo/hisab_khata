import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { COOKIE_NAMES } from "../common/constants/cookies.js";
import { ForbiddenError } from "../common/errors/AppError.js";
import { timingSafeEqualString } from "../common/utils/crypto.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function csrfGuardMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  // Pure Bearer-token API / Swagger calls (with no auth cookie) are immune to CSRF
  const hasAuthorizationBearer =
    typeof req.headers.authorization === "string" &&
    req.headers.authorization.startsWith("Bearer ");
  const hasAuthCookie =
    Boolean(req.cookies?.[COOKIE_NAMES.ACCESS]) || Boolean(req.cookies?.[COOKIE_NAMES.REFRESH]);

  if (hasAuthorizationBearer && !hasAuthCookie) {
    next();
    return;
  }

  // If neither cookie nor bearer is present (e.g., /auth/login), still verify Origin if sent
  const origin = req.headers.origin;
  const isSwaggerDevOrigin =
    env.ENABLE_SWAGGER &&
    !env.isProduction &&
    (origin === `http://localhost:${env.PORT}` || origin === `http://127.0.0.1:${env.PORT}`);
  if (typeof origin === "string" && !env.allowedOrigins.includes(origin) && !isSwaggerDevOrigin) {
    next(new ForbiddenError("Untrusted request origin", "CSRF_ORIGIN_MISMATCH"));
    return;
  }

  // Login is protected by Origin verification above; do not block if a stale auth cookie exists without X-CSRF-Token
  if (req.path === "/api/v1/auth/login" || !hasAuthCookie) {
    next();
    return;
  }

  const csrfCookie = req.cookies?.[COOKIE_NAMES.CSRF];
  const csrfHeader = req.headers["x-csrf-token"];

  if (
    typeof csrfCookie !== "string" ||
    typeof csrfHeader !== "string" ||
    csrfCookie.length < 16 ||
    !timingSafeEqualString(csrfCookie, csrfHeader)
  ) {
    next(new ForbiddenError("Invalid or missing CSRF token", "CSRF_TOKEN_INVALID"));
    return;
  }

  next();
}
