import { pathToFileURL } from "node:url";
import { eq } from "drizzle-orm";
import { db, closeDatabasePool } from "../../config/database.js";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_CODES,
} from "../../common/constants/permissions.js";
import { hashPassword } from "../../common/utils/crypto.js";
import {
  customers,
  permissions,
  rolePermissions,
  roles,
  users,
} from "../schema/index.js";

export async function seedCoreRbacAndOwner(): Promise<void> {
  // 1. Upsert all permissions
  for (const perm of ALL_PERMISSIONS) {
    await db
      .insert(permissions)
      .values({
        key: perm.key,
        module: perm.module,
        description: perm.description,
      })
      .onConflictDoUpdate({
        target: permissions.key,
        set: {
          module: perm.module,
          description: perm.description,
        },
      });
  }

  const allPermRows = await db.select().from(permissions);
  const permIdByKey = new Map(allPermRows.map((p) => [p.key, p.id]));

  // 2. Upsert system roles
  const systemRoles = [
    {
      code: ROLE_CODES.OWNER,
      name: "Business Owner",
      description: "Full administrative, financial, margin, RBAC, and audit authority",
      isSystem: true,
    },
    {
      code: ROLE_CODES.MANAGER,
      name: "Store Manager",
      description: "Inventory, procurement, sales, Baki management, and operational oversight",
      isSystem: true,
    },
    {
      code: ROLE_CODES.STAFF,
      name: "Sales Staff / Cashier",
      description: "Dual-mode POS billing, customer creation, and Baki collection without cost visibility",
      isSystem: true,
    },
  ];

  for (const roleDef of systemRoles) {
    await db
      .insert(roles)
      .values(roleDef)
      .onConflictDoUpdate({
        target: roles.code,
        set: {
          name: roleDef.name,
          description: roleDef.description,
          isSystem: true,
        },
      });
  }

  const roleRows = await db.select().from(roles);
  const roleIdByCode = new Map(roleRows.map((r) => [r.code, r.id]));

  // 3. Assign default role permissions (idempotent)
  for (const [roleCode, permKeys] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    const roleId = roleIdByCode.get(roleCode);
    if (!roleId) continue;

    for (const permKey of permKeys) {
      const permissionId = permIdByKey.get(permKey);
      if (!permissionId) continue;

      await db
        .insert(rolePermissions)
        .values({ roleId, permissionId })
        .onConflictDoNothing();
    }
  }

  // 4. Create initial OWNER account if none exists yet
  const ownerRoleId = roleIdByCode.get(ROLE_CODES.OWNER);
  if (!ownerRoleId) {
    throw new Error("OWNER role failed to seed");
  }

  const existingOwners = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.roleId, ownerRoleId))
    .limit(1);

  if (existingOwners.length === 0) {
    const normalizedEmail = env.SEED_OWNER_EMAIL.trim().toLowerCase();
    const passwordHash = await hashPassword(env.SEED_OWNER_PASSWORD);
    await db.insert(users).values({
      name: env.SEED_OWNER_NAME,
      email: normalizedEmail,
      passwordHash,
      roleId: ownerRoleId,
      isActive: true,
      mustChangePassword: false,
    });
    logger.info({ email: normalizedEmail }, "Seeded initial OWNER account");
  } else {
    logger.info("OWNER account already exists, skipping owner creation");
  }

  // 5. Ensure default Walk-in Customer exists (cash-only retail billing)
  const existingWalkIn = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.isWalkIn, true))
    .limit(1);

  if (existingWalkIn.length === 0) {
    await db.insert(customers).values({
      name: "Walk-in Customer",
      customerType: "RETAIL",
      creditLimit: "0.00",
      isWalkIn: true,
      isActive: true,
      notes: "Default walk-in retail customer (cash/paid sales only)",
    });
    logger.info("Seeded default Walk-in Customer");
  }
}

const isDirectRun =
  typeof process !== "undefined" &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]!).href;

if (isDirectRun) {
  seedCoreRbacAndOwner()
    .then(async () => {
      logger.info("Database seed completed successfully");
      await closeDatabasePool();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error({ err }, "Database seed failed");
      await closeDatabasePool();
      process.exit(1);
    });
}
