import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../common/errors/AppError.js";
import { hashPassword } from "../../common/utils/crypto.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import { resolveEffectivePermissions } from "../../common/utils/rbac.js";
import {
  permissions,
  roles,
  sessions,
  userPermissionOverrides,
  users,
} from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type {
  CreateUserInput,
  ListUsersQuery,
  SetUserPermissionOverridesInput,
  UpdateUserInput,
} from "./users.schema.js";

export async function listUsers(query: ListUsersQuery) {
  const conditions = [];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern)));
  }

  if (query.roleCode) {
    conditions.push(eq(roles.code, query.roleCode));
  }

  if (typeof query.isActive === "boolean") {
    conditions.push(eq(users.isActive, query.isActive));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        roleId: users.roleId,
        roleCode: roles.code,
        roleName: roles.name,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(whereClause)
      .orderBy(desc(users.createdAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(whereClause),
  ]);

  const total = countRows[0]?.count ?? 0;
  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createUserAccount(input: CreateUserInput, req: Request) {
  const normalizedEmail = input.email.trim().toLowerCase();

  const [existing, roleRows] = await Promise.all([
    db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1),
    db.select().from(roles).where(eq(roles.code, input.roleCode)).limit(1),
  ]);

  if (existing.length > 0) {
    throw new ConflictError("A user with this email already exists", "EMAIL_EXISTS");
  }

  const targetRole = roleRows[0];
  if (!targetRole) {
    throw new BadRequestError("Invalid role specified", "INVALID_ROLE");
  }

  const passwordHash = await hashPassword(input.password);

  const inserted = await db
    .insert(users)
    .values({
      name: input.name,
      email: normalizedEmail,
      phone: input.phone ?? null,
      passwordHash,
      roleId: targetRole.id,
      isActive: true,
      mustChangePassword: input.mustChangePassword,
    })
    .returning({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      roleId: users.roleId,
      isActive: users.isActive,
      mustChangePassword: users.mustChangePassword,
      createdAt: users.createdAt,
    });

  const created = inserted[0]!;

  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "USER_CREATED",
    entityType: "user",
    entityId: created.id,
    severity: "INFO",
    afterState: {
      name: created.name,
      email: created.email,
      roleCode: targetRole.code,
    },
    req,
  });

  return {
    ...created,
    roleCode: targetRole.code,
    roleName: targetRole.name,
  };
}

export async function updateUserAccount(
  userId: string,
  input: UpdateUserInput,
  req: Request,
) {
  const existingRows = await db
    .select({
      id: users.id,
      name: users.name,
      phone: users.phone,
      roleId: users.roleId,
      roleCode: roles.code,
      isActive: users.isActive,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.id, userId))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError("User not found", "USER_NOT_FOUND");
  }

  if (req.auth?.userId === userId && input.isActive === false) {
    throw new BadRequestError("You cannot deactivate your own active account", "SELF_DEACTIVATE");
  }

  let nextRoleId = existing.roleId;
  let nextRoleCode = existing.roleCode;

  if (input.roleCode && input.roleCode !== existing.roleCode) {
    if (req.auth?.userId === userId) {
      throw new BadRequestError("You cannot change your own role", "SELF_ROLE_CHANGE");
    }
    const roleRows = await db
      .select()
      .from(roles)
      .where(eq(roles.code, input.roleCode))
      .limit(1);
    const targetRole = roleRows[0];
    if (!targetRole) {
      throw new BadRequestError("Invalid role specified", "INVALID_ROLE");
    }
    nextRoleId = targetRole.id;
    nextRoleCode = targetRole.code;
  }

  const now = new Date();

  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(users)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.roleCode !== undefined ? { roleId: nextRoleId } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        roleId: users.roleId,
        isActive: users.isActive,
        updatedAt: users.updatedAt,
      });

    // Immediately revoke all active sessions when user is disabled or role changes
    if (input.isActive === false || (input.roleCode && input.roleCode !== existing.roleCode)) {
      await tx
        .update(sessions)
        .set({
          isRevoked: true,
          revokedReason: input.isActive === false ? "ACCOUNT_DISABLED" : "ROLE_CHANGED",
          revokedAt: now,
        })
        .where(and(eq(sessions.userId, userId), eq(sessions.isRevoked, false)));
    }

    return rows[0]!;
  });

  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "USER_UPDATED",
    entityType: "user",
    entityId: userId,
    severity: input.isActive === false ? "WARN" : "INFO",
    beforeState: {
      name: existing.name,
      phone: existing.phone,
      roleCode: existing.roleCode,
      isActive: existing.isActive,
    },
    afterState: {
      name: updated.name,
      phone: updated.phone,
      roleCode: nextRoleCode,
      isActive: updated.isActive,
    },
    req,
  });

  return {
    ...updated,
    roleCode: nextRoleCode,
  };
}

export async function setUserPermissionOverrides(
  userId: string,
  input: SetUserPermissionOverridesInput,
  req: Request,
) {
  const userRows = await db
    .select({ id: users.id, roleId: users.roleId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const user = userRows[0];
  if (!user) {
    throw new NotFoundError("User not found", "USER_NOT_FOUND");
  }

  const requestedKeys = Array.from(new Set(input.overrides.map((o) => o.permissionKey)));
  const permRows =
    requestedKeys.length > 0
      ? await db
          .select({ id: permissions.id, key: permissions.key })
          .from(permissions)
          .where(inArray(permissions.key, requestedKeys))
      : [];

  if (permRows.length !== requestedKeys.length) {
    const found = new Set(permRows.map((p) => p.key));
    const unknown = requestedKeys.filter((k) => !found.has(k));
    throw new BadRequestError("Unknown permission keys provided", "UNKNOWN_PERMISSION", {
      unknown,
    });
  }

  const permIdByKey = new Map(permRows.map((p) => [p.key, p.id]));
  const previousOverrides = await db
    .select({ key: permissions.key, effect: userPermissionOverrides.effect })
    .from(userPermissionOverrides)
    .innerJoin(permissions, eq(userPermissionOverrides.permissionId, permissions.id))
    .where(eq(userPermissionOverrides.userId, userId));

  await db.transaction(async (tx) => {
    await tx.delete(userPermissionOverrides).where(eq(userPermissionOverrides.userId, userId));

    if (input.overrides.length > 0) {
      const deduped = new Map<string, "GRANT" | "REVOKE">();
      for (const item of input.overrides) {
        deduped.set(item.permissionKey, item.effect);
      }

      await tx.insert(userPermissionOverrides).values(
        Array.from(deduped.entries()).map(([key, effect]) => ({
          userId,
          permissionId: permIdByKey.get(key)!,
          effect,
          updatedBy: req.auth?.userId ?? null,
        })),
      );
    }
  });

  const effective = await resolveEffectivePermissions(userId, user.roleId);

  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "USER_PERMISSION_OVERRIDES_UPDATED",
    entityType: "user",
    entityId: userId,
    severity: "WARN",
    beforeState: { overrides: previousOverrides },
    afterState: { overrides: input.overrides },
    req,
  });

  return {
    userId,
    overrides: input.overrides,
    effectivePermissions: Array.from(effective).sort(),
  };
}
