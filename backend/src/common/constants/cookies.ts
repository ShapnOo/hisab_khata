import type { CookieOptions } from "express";
import { env } from "../../config/env.js";

export const COOKIE_NAMES = {
  ACCESS: env.COOKIE_SECURE ? "__Host-hk_access" : "hk_access",
  REFRESH: env.COOKIE_SECURE ? "__Host-hk_refresh" : "hk_refresh",
  CSRF: "hk_csrf",
} as const;

function baseHttpOnlyCookieOptions(maxAgeMs: number): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: "/",
    maxAge: maxAgeMs,
    ...(env.COOKIE_DOMAIN && !env.COOKIE_SECURE ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function getAccessCookieOptions(): CookieOptions {
  return baseHttpOnlyCookieOptions(env.ACCESS_TOKEN_TTL_SECONDS * 1000);
}

export function getRefreshCookieOptions(): CookieOptions {
  return baseHttpOnlyCookieOptions(env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function getCsrfCookieOptions(): CookieOptions {
  return {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: "/",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

export function getClearCookieOptions(httpOnly: boolean): CookieOptions {
  return {
    httpOnly,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: "/",
  };
}
