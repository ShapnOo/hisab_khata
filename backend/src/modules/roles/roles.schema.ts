import { z } from "zod";

export const roleIdParamsSchema = z
  .object({
    roleId: z.string().uuid("Invalid role ID"),
  })
  .strict();

export const createRoleSchema = z
  .object({
    name: z.string().trim().min(2, "Role name is too short").max(60),
    code: z
      .string()
      .trim()
      .min(2, "Role code is too short")
      .max(32)
      .regex(/^[A-Za-z0-9_]+$/, "Role code can only contain letters, numbers, and underscores")
      .transform((v) => v.toUpperCase()),
    description: z.string().trim().max(255).optional().nullable(),
    permissionKeys: z.array(z.string().min(3).max(80)).max(200).optional().default([]),
  })
  .strict();

export const updateRolePermissionsSchema = z
  .object({
    permissionKeys: z.array(z.string().min(3).max(80)).max(200),
  })
  .strict();

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
