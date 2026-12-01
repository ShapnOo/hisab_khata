import { z } from "zod";

export const roleIdParamsSchema = z
  .object({
    roleId: z.string().uuid("Invalid role ID"),
  })
  .strict();

export const updateRolePermissionsSchema = z
  .object({
    permissionKeys: z.array(z.string().min(3).max(80)).max(200),
  })
  .strict();

export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
