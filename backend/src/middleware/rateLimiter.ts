import { RateLimiterMemory } from "rate-limiter-flexible";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { TooManyRequestsError } from "../common/errors/AppError.js";

const globalLimiter = new RateLimiterMemory({
  points: env.isTest ? 5_000 : 200,
  duration: 60,
});

const authIpLimiter = new RateLimiterMemory({
  points: env.isTest ? 500 : 20,
  duration: 60 * 15, // 20 attempts per 15 min per IP
});

const authAccountLimiter = new RateLimiterMemory({
  points: env.isTest ? 500 : 8,
  duration: 60 * 15, // 8 attempts per 15 min per email+IP
});

const testEnforcedAuthLimiter = new RateLimiterMemory({
  points: 3,
  duration: 60,
});

const refreshLimiter = new RateLimiterMemory({
  points: env.isTest ? 500 : 30,
  duration: 60,
});

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

export async function globalRateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await globalLimiter.consume(getClientIp(req));
    next();
  } catch (rateLimiterRes) {
    const retrySecs =
      typeof (rateLimiterRes as { msBeforeNext?: number })?.msBeforeNext === "number"
        ? Math.ceil((rateLimiterRes as { msBeforeNext: number }).msBeforeNext / 1000)
        : 60;
    res.setHeader("Retry-After", String(retrySecs));
    next(new TooManyRequestsError());
  }
}

export async function loginRateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (env.isTest && req.headers["x-test-enforce-rate-limit"] !== "true") {
    next();
    return;
  }

  const ip = getClientIp(req);
  const rawEmail =
    typeof req.body === "object" && req.body !== null && "email" in req.body
      ? String((req.body as { email: unknown }).email).trim().toLowerCase()
      : "anonymous";

  try {
    if (env.isTest && req.headers["x-test-enforce-rate-limit"] === "true") {
      await testEnforcedAuthLimiter.consume(`${ip}:${rawEmail}`);
    } else {
      await Promise.all([
        authIpLimiter.consume(ip),
        authAccountLimiter.consume(`${ip}:${rawEmail}`),
      ]);
    }
    next();
  } catch (rateLimiterRes) {
    const retrySecs =
      typeof (rateLimiterRes as { msBeforeNext?: number })?.msBeforeNext === "number"
        ? Math.ceil((rateLimiterRes as { msBeforeNext: number }).msBeforeNext / 1000)
        : 60;
    res.setHeader("Retry-After", String(retrySecs));
    next(new TooManyRequestsError("Too many login attempts. Please wait before trying again."));
  }
}

export async function refreshRateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await refreshLimiter.consume(getClientIp(req));
    next();
  } catch (rateLimiterRes) {
    const retrySecs =
      typeof (rateLimiterRes as { msBeforeNext?: number })?.msBeforeNext === "number"
        ? Math.ceil((rateLimiterRes as { msBeforeNext: number }).msBeforeNext / 1000)
        : 60;
    res.setHeader("Retry-After", String(retrySecs));
    next(new TooManyRequestsError("Too many token refresh attempts. Please try again later."));
  }
}
