import crypto from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { env } from "../../config/env.js";
import type { RoleCode } from "../../common/constants/permissions.js";
import {
  BadRequestError,
  ForbiddenError,
  LockedError,
  UnauthorizedError,
} from "../../common/errors/AppError.js";
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signAccessToken,
  verifyPassword,
} from "../../common/utils/crypto.js";
import { resolveEffectivePermissions } from "../../common/utils/rbac.js";
import { revokedAccessTokens, roles, sessions, users } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type { ChangePasswordInput, LoginInput } from "./auth.schema.js";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export interface AuthTokenBundle {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    roleCode: RoleCode;
    roleName: string;
    mustChangePassword: boolean;
    permissions: string[];
  };
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  expiresIn: number;
}

export async function loginWithPassword(
  input: LoginInput,
  req: Request,
): Promise<AuthTokenBundle> {
  const email = input.email.trim().toLowerCase();
  const now = new Date();

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      passwordHash: users.passwordHash,
      roleId: users.roleId,
      roleCode: roles.code,
      roleName: roles.name,
      isActive: users.isActive,
      mustChangePassword: users.mustChangePassword,
      failedAttempts: users.failedAttempts,
      lockedUntil: users.lockedUntil,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.email, email))
    .limit(1);

  const user = rows[0];

  if (!user) {
    await verifyPassword(DUMMY_PASSWORD_HASH, input.password).catch(() => false);
    await recordAuditLog({
      action: "AUTH_LOGIN_FAILED",
      entityType: "auth",
      severity: "WARN",
      metadata: { email, reason: "USER_NOT_FOUND" },
      req,
    });
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (user.lockedUntil && user.lockedUntil > now) {
    throw new LockedError(
      "Account is temporarily locked due to multiple failed attempts. Please try again later.",
      "ACCOUNT_LOCKED",
      { lockedUntil: user.lockedUntil.toISOString() },
    );
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid) {
    const lockDeadline = new Date(now.getTime() + LOCKOUT_MINUTES * 60_000).toISOString();
    const [updatedFail] = await db
      .update(users)
      .set({
        failedAttempts: sql`${users.failedAttempts} + 1`,
        lockedUntil: sql`CASE WHEN ${users.failedAttempts} + 1 >= ${MAX_FAILED_ATTEMPTS} THEN ${lockDeadline}::timestamptz ELSE ${users.lockedUntil} END`,
        updatedAt: now,
      })
      .where(eq(users.id, user.id))
      .returning({
        failedAttempts: users.failedAttempts,
        lockedUntil: users.lockedUntil,
      });

    const nextFailedAttempts = updatedFail?.failedAttempts ?? user.failedAttempts + 1;
    const lockedUntil = updatedFail?.lockedUntil ?? null;
    const shouldLock = nextFailedAttempts >= MAX_FAILED_ATTEMPTS;

    await recordAuditLog({
      actorId: user.id,
      action: shouldLock ? "AUTH_ACCOUNT_LOCKED" : "AUTH_LOGIN_FAILED",
      entityType: "user",
      entityId: user.id,
      severity: "WARN",
      metadata: { failedAttempts: nextFailedAttempts, locked: shouldLock },
      req,
    });

    if (shouldLock && lockedUntil) {
      throw new LockedError(
        "Account temporarily locked due to repeated failed login attempts.",
        "ACCOUNT_LOCKED",
        { lockedUntil: lockedUntil.toISOString() },
      );
    }

    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (!user.isActive) {
    await recordAuditLog({
      actorId: user.id,
      action: "AUTH_LOGIN_BLOCKED_INACTIVE",
      entityType: "user",
      entityId: user.id,
      severity: "WARN",
      req,
    });
    throw new ForbiddenError("Your account has been deactivated by an administrator", "ACCOUNT_INACTIVE");
  }

  const sessionId = crypto.randomUUID();
  const tokenFamilyId = crypto.randomUUID();
  const refreshToken = generateOpaqueToken(32);
  const refreshTokenHash = sha256Hex(refreshToken);
  const refreshExpiresAt = new Date(
    now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );
  const ipAddress = req.ip || req.socket?.remoteAddress || null;
  const userAgent = req.headers["user-agent"] ?? null;

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        failedAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    await tx.insert(sessions).values({
      id: sessionId,
      userId: user.id,
      refreshTokenHash,
      tokenFamilyId,
      isRevoked: false,
      ipAddress,
      userAgent,
      expiresAt: refreshExpiresAt,
      createdAt: now,
      lastUsedAt: now,
    });
  });

  const roleCode = user.roleCode as RoleCode;
  const [{ token: accessToken }, permissionsSet] = await Promise.all([
    signAccessToken({
      userId: user.id,
      roleCode,
      sessionId,
    }),
    resolveEffectivePermissions(user.id, user.roleId),
  ]);

  await recordAuditLog({
    actorId: user.id,
    action: "AUTH_LOGIN_SUCCESS",
    entityType: "session",
    entityId: sessionId,
    severity: "INFO",
    req,
  });

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      roleCode,
      roleName: user.roleName,
      mustChangePassword: user.mustChangePassword,
      permissions: Array.from(permissionsSet).sort(),
    },
    accessToken,
    refreshToken,
    csrfToken: generateOpaqueToken(24),
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  };
}

export async function rotateRefreshSession(
  rawRefreshToken: string | undefined,
  req: Request,
): Promise<AuthTokenBundle> {
  if (!rawRefreshToken) {
    throw new UnauthorizedError("Refresh token is missing", "MISSING_REFRESH_TOKEN");
  }

  const refreshHash = sha256Hex(rawRefreshToken);
  const now = new Date();

  const existingRows = await db
    .select({
      sessionId: sessions.id,
      userId: sessions.userId,
      tokenFamilyId: sessions.tokenFamilyId,
      isRevoked: sessions.isRevoked,
      expiresAt: sessions.expiresAt,
      userName: users.name,
      userEmail: users.email,
      userPhone: users.phone,
      userActive: users.isActive,
      mustChangePassword: users.mustChangePassword,
      roleId: users.roleId,
      roleCode: roles.code,
      roleName: roles.name,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(sessions.refreshTokenHash, refreshHash))
    .limit(1);

  const sessionRecord = existingRows[0];
  if (!sessionRecord) {
    throw new UnauthorizedError("Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  // Refresh Token Reuse Detection: if a rotated/revoked token is presented again, revoke whole family
  if (sessionRecord.isRevoked) {
    await db
      .update(sessions)
      .set({
        isRevoked: true,
        revokedReason: "REFRESH_TOKEN_REUSE_DETECTED",
        revokedAt: now,
      })
      .where(
        and(
          eq(sessions.tokenFamilyId, sessionRecord.tokenFamilyId),
          eq(sessions.isRevoked, false),
        ),
      );

    await recordAuditLog({
      actorId: sessionRecord.userId,
      action: "SECURITY_REFRESH_TOKEN_REUSE_DETECTED",
      entityType: "session_family",
      entityId: sessionRecord.tokenFamilyId,
      severity: "CRITICAL",
      metadata: { compromisedSessionId: sessionRecord.sessionId },
      req,
    });

    throw new UnauthorizedError(
      "Refresh token reuse detected. Session family has been revoked.",
      "TOKEN_REUSE_DETECTED",
    );
  }

  if (sessionRecord.expiresAt <= now) {
    throw new UnauthorizedError("Refresh token has expired", "REFRESH_TOKEN_EXPIRED");
  }

  if (!sessionRecord.userActive) {
    throw new ForbiddenError("Account has been deactivated", "ACCOUNT_INACTIVE");
  }

  const newSessionId = crypto.randomUUID();
  const newRefreshToken = generateOpaqueToken(32);
  const newRefreshHash = sha256Hex(newRefreshToken);
  const newExpiresAt = new Date(
    now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );
  const ipAddress = req.ip || req.socket?.remoteAddress || null;
  const userAgent = req.headers["user-agent"] ?? null;

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(sessions)
      .set({
        isRevoked: true,
        revokedReason: "ROTATED",
        revokedAt: now,
        lastUsedAt: now,
      })
      .where(and(eq(sessions.id, sessionRecord.sessionId), eq(sessions.isRevoked, false)))
      .returning({ id: sessions.id });

    if (updated.length === 0) {
      throw new UnauthorizedError("Concurrent refresh race detected", "SESSION_REVOKED");
    }

    await tx.insert(sessions).values({
      id: newSessionId,
      userId: sessionRecord.userId,
      refreshTokenHash: newRefreshHash,
      tokenFamilyId: sessionRecord.tokenFamilyId,
      isRevoked: false,
      ipAddress,
      userAgent,
      expiresAt: newExpiresAt,
      createdAt: now,
      lastUsedAt: now,
    });
  });

  const roleCode = sessionRecord.roleCode as RoleCode;
  const [{ token: accessToken }, permissionsSet] = await Promise.all([
    signAccessToken({
      userId: sessionRecord.userId,
      roleCode,
      sessionId: newSessionId,
    }),
    resolveEffectivePermissions(sessionRecord.userId, sessionRecord.roleId),
  ]);

  return {
    user: {
      id: sessionRecord.userId,
      name: sessionRecord.userName,
      email: sessionRecord.userEmail,
      phone: sessionRecord.userPhone,
      roleCode,
      roleName: sessionRecord.roleName,
      mustChangePassword: sessionRecord.mustChangePassword,
      permissions: Array.from(permissionsSet).sort(),
    },
    accessToken,
    refreshToken: newRefreshToken,
    csrfToken: generateOpaqueToken(24),
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  };
}

export async function logoutSession(req: Request): Promise<void> {
  if (!req.auth) return;

  const now = new Date();
  const accessTokenExpiresAt = new Date(now.getTime() + env.ACCESS_TOKEN_TTL_SECONDS * 1000);

  await db.transaction(async (tx) => {
    await tx
      .update(sessions)
      .set({
        isRevoked: true,
        revokedReason: "USER_LOGOUT",
        revokedAt: now,
      })
      .where(eq(sessions.id, req.auth!.sessionId));

    await tx
      .insert(revokedAccessTokens)
      .values({
        jti: req.auth!.jti,
        userId: req.auth!.userId,
        expiresAt: accessTokenExpiresAt,
      })
      .onConflictDoNothing();
  });

  await recordAuditLog({
    actorId: req.auth.userId,
    action: "AUTH_LOGOUT",
    entityType: "session",
    entityId: req.auth.sessionId,
    severity: "INFO",
    req,
  });
}

export async function changeCurrentPassword(
  input: ChangePasswordInput,
  req: Request,
): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }

  if (input.currentPassword === input.newPassword) {
    throw new BadRequestError(
      "New password must differ from current password",
      "PASSWORD_REUSE_DISALLOWED",
    );
  }

  const rows = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, req.auth.userId))
    .limit(1);

  const user = rows[0];
  if (!user) {
    throw new UnauthorizedError();
  }

  const valid = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!valid) {
    await recordAuditLog({
      actorId: req.auth.userId,
      action: "AUTH_PASSWORD_CHANGE_FAILED",
      entityType: "user",
      entityId: req.auth.userId,
      severity: "WARN",
      req,
    });
    throw new UnauthorizedError("Current password is incorrect", "INVALID_CURRENT_PASSWORD");
  }

  const newHash = await hashPassword(input.newPassword);
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: false,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    // Revoke all other sessions for security hygiene
    await tx
      .update(sessions)
      .set({
        isRevoked: true,
        revokedReason: "PASSWORD_CHANGED",
        revokedAt: now,
      })
      .where(and(eq(sessions.userId, user.id), ne(sessions.id, req.auth!.sessionId)));
  });

  await recordAuditLog({
    actorId: req.auth.userId,
    action: "AUTH_PASSWORD_CHANGED",
    entityType: "user",
    entityId: req.auth.userId,
    severity: "INFO",
    req,
  });
}
