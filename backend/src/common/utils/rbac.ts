import { eq } from "drizzle-orm";
import { db } from "../../config/database.js";
import { permissions, rolePermissions, userPermissionOverrides } from "../../db/schema/index.js";
import type { PermissionKey } from "../constants/permissions.js";

export async function resolveEffectivePermissions(
  userId: string,
  roleId: string,
): Promise<Set<PermissionKey>> {
  const [rolePerms, overrides] = await Promise.all([
    db
      .select({ key: permissions.key })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, roleId)),
    db
      .select({
        key: permissions.key,
        effect: userPermissionOverrides.effect,
      })
      .from(userPermissionOverrides)
      .innerJoin(permissions, eq(userPermissionOverrides.permissionId, permissions.id))
      .where(eq(userPermissionOverrides.userId, userId)),
  ]);

  const effective = new Set<PermissionKey>(rolePerms.map((row) => row.key as PermissionKey));

  for (const override of overrides) {
    const key = override.key as PermissionKey;
    if (override.effect === "GRANT") {
      effective.add(key);
    } else if (override.effect === "REVOKE") {
      effective.delete(key);
    }
  }

  return effective;
}
