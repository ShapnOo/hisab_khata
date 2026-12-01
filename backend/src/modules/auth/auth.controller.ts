import type { Request, Response } from "express";
import {
  COOKIE_NAMES,
  getAccessCookieOptions,
  getClearCookieOptions,
  getCsrfCookieOptions,
  getRefreshCookieOptions,
} from "../../common/constants/cookies.js";
import { sendNoContent, sendSuccess } from "../../common/http/apiResponse.js";
import { UnauthorizedError } from "../../common/errors/AppError.js";
import type { ChangePasswordInput, LoginInput } from "./auth.schema.js";
import {
  changeCurrentPassword,
  loginWithPassword,
  logoutSession,
  rotateRefreshSession,
} from "./auth.service.js";

function setSessionCookies(
  res: Response,
  bundle: { accessToken: string; refreshToken: string; csrfToken: string },
): void {
  res.cookie(COOKIE_NAMES.ACCESS, bundle.accessToken, getAccessCookieOptions());
  res.cookie(COOKIE_NAMES.REFRESH, bundle.refreshToken, getRefreshCookieOptions());
  res.cookie(COOKIE_NAMES.CSRF, bundle.csrfToken, getCsrfCookieOptions());
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as LoginInput;
  const bundle = await loginWithPassword(input, req);

  setSessionCookies(res, bundle);

  sendSuccess(res, {
    user: bundle.user,
    accessToken: bundle.accessToken,
    tokenType: "Bearer",
    expiresIn: bundle.expiresIn,
  });
}

export async function refreshHandler(req: Request, res: Response): Promise<void> {
  const rawRefreshToken = req.cookies?.[COOKIE_NAMES.REFRESH];
  const bundle = await rotateRefreshSession(rawRefreshToken, req);

  setSessionCookies(res, bundle);

  sendSuccess(res, {
    user: bundle.user,
    accessToken: bundle.accessToken,
    tokenType: "Bearer",
    expiresIn: bundle.expiresIn,
  });
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  await logoutSession(req);

  res.clearCookie(COOKIE_NAMES.ACCESS, getClearCookieOptions(true));
  res.clearCookie(COOKIE_NAMES.REFRESH, getClearCookieOptions(true));
  res.clearCookie(COOKIE_NAMES.CSRF, getClearCookieOptions(false));

  sendNoContent(res);
}

export async function meHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }

  sendSuccess(res, {
    id: req.auth.userId,
    name: req.auth.name,
    email: req.auth.email,
    roleCode: req.auth.roleCode,
    permissions: Array.from(req.auth.permissions).sort(),
  });
}

export async function changePasswordHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as ChangePasswordInput;
  await changeCurrentPassword(input, req);
  sendSuccess(res, { updated: true });
}
