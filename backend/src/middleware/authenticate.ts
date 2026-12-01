import { and, eq, gt } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db } from "../config/database.js";
import { COOKIE_NAMES } from "../common/constants/cookies.js";
import type { RoleCode } from "../common/constants/permissions.js";
import { UnauthorizedError } from "../common/errors/AppError.js";
import { verifyAccessToken } from "../common/utils/crypto.js";
import { resolveEffectivePermissions } from "../common/utils/rbac.js";
import { revokedAccessTokens, roles, sessions, users } from "../db/schema/index.js";

function extractAccessToken(
  req: Request,
): { token: string; authMethod: "bearer" | "cookie" } | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) {
      return { token: bearer, authMethod: "bearer" };
    }
  }

  const cookieToken = req.cookies?.[COOKIE_NAMES.ACCESS];
  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return { token: cookieToken, authMethod: "cookie" };
  }

  return null;
}

export async function authenticateMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const extracted = extractAccessToken(req);
    if (!extracted) {
      throw new UnauthorizedError("Missing authentication token", "MISSING_TOKEN");
    }

    let claims;
    try {
      claims = await verifyAccessToken(extracted.token);
    } catch {
      throw new UnauthorizedError("Invalid or expired access token", "INVALID_TOKEN");
    }

    const now = new Date();

    const [revokedRows, sessionRows, userRows] = await Promise.all([
      db
        .select({ jti: revokedAccessTokens.jti })
        .from(revokedAccessTokens)
        .where(eq(revokedAccessTokens.jti, claims.jti))
        .limit(1),
      db
        .select({
          id: sessions.id,
          isRevoked: sessions.isRevoked,
          expiresAt: sessions.expiresAt,
        })
        .from(sessions)
        .where(
          and(
            eq(sessions.id, claims.sessionId),
            eq(sessions.userId, claims.sub),
            eq(sessions.isRevoked, false),
            gt(sessions.expiresAt, now),
          ),
        )
        .limit(1),
      db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          roleId: users.roleId,
          roleCode: roles.code,
          isActive: users.isActive,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(users.id, claims.sub))
        .limit(1),
    ]);

    if (revokedRows.length > 0) {
      throw new UnauthorizedError("Access token has been revoked", "TOKEN_REVOKED");
    }

    if (sessionRows.length === 0) {
      throw new UnauthorizedError("Session is no longer active", "SESSION_REVOKED");
    }

    const user = userRows[0];
    if (!user || !user.isActive) {
      throw new UnauthorizedError("User account is inactive or unavailable", "ACCOUNT_INACTIVE");
    }

    const effectivePermissions = await resolveEffectivePermissions(user.id, user.roleId);

    req.auth = {
      userId: user.id,
      email: user.email,
      name: user.name,
      roleId: user.roleId,
      roleCode: user.roleCode as RoleCode,
      sessionId: claims.sessionId,
      jti: claims.jti,
      authMethod: extracted.authMethod,
      permissions: effectivePermissions,
    };

    next();
  } catch (err) {
    next(err);
  }
}
