import { asc, eq, inArray } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { ROLE_CODES } from "../../common/constants/permissions.js";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../../common/errors/AppError.js";
import { permissions, rolePermissions, roles } from "../../db/schema/index.js";
import { recordAuditLog } from "../audit-logs/audit.service.js";
import type { UpdateRolePermissionsInput } from "./roles.schema.js";

export async function listRolesAndPermissions() {
  const [roleRows, permissionRows, mappingRows] = await Promise.all([
    db.select().from(roles).orderBy(asc(roles.code)),
    db.select().from(permissions).orderBy(asc(permissions.module), asc(permissions.key)),
    db
      .select({
        roleId: rolePermissions.roleId,
        permissionKey: permissions.key,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id)),
  ]);

  const permsByRole = new Map<string, string[]>();
  for (const row of mappingRows) {
    const list = permsByRole.get(row.roleId) ?? [];
    list.push(row.permissionKey);
    permsByRole.set(row.roleId, list);
  }

  return {
    roles: roleRows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      permissions: (permsByRole.get(r.id) ?? []).sort(),
    })),
    permissionsCatalog: permissionRows.map((p) => ({
      id: p.id,
      key: p.key,
      module: p.module,
      description: p.description,
    })),
  };
}

export async function updateRoleDefaultPermissions(
  roleId: string,
  input: UpdateRolePermissionsInput,
  req: Request,
) {
  const roleRows = await db.select().from(roles).where(eq(roles.id, roleId)).limit(1);
  const targetRole = roleRows[0];

  if (!targetRole) {
    throw new NotFoundError("Role not found", "ROLE_NOT_FOUND");
  }

  if (targetRole.code === ROLE_CODES.OWNER) {
    throw new ForbiddenError(
      "OWNER role permissions cannot be restricted or modified",
      "OWNER_ROLE_IMMUTABLE",
    );
  }

  const uniqueKeys = Array.from(new Set(input.permissionKeys));
  const permRows =
    uniqueKeys.length > 0
      ? await db
          .select({ id: permissions.id, key: permissions.key })
          .from(permissions)
          .where(inArray(permissions.key, uniqueKeys))
      : [];

  if (permRows.length !== uniqueKeys.length) {
    const found = new Set(permRows.map((p) => p.key));
    const unknown = uniqueKeys.filter((k) => !found.has(k));
    throw new BadRequestError("Unknown permission keys provided", "UNKNOWN_PERMISSION", {
      unknown,
    });
  }

  const previousPerms = await db
    .select({ key: permissions.key })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, roleId));

  await db.transaction(async (tx) => {
    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));

    if (permRows.length > 0) {
      await tx.insert(rolePermissions).values(
        permRows.map((p) => ({
          roleId,
          permissionId: p.id,
        })),
      );
    }
  });

  await recordAuditLog({
    actorId: req.auth?.userId ?? null,
    action: "ROLE_PERMISSIONS_UPDATED",
    entityType: "role",
    entityId: roleId,
    severity: "WARN",
    beforeState: { permissionKeys: previousPerms.map((p) => p.key).sort() },
    afterState: { permissionKeys: uniqueKeys.sort() },
    req,
  });

  return {
    id: targetRole.id,
    code: targetRole.code,
    name: targetRole.name,
    permissions: uniqueKeys.sort(),
  };
}
