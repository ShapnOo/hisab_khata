import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";
import { strongPasswordSchema } from "../auth/auth.schema.js";

export const userIdParamsSchema = z
  .object({
    userId: z.string().uuid("Invalid user ID"),
  })
  .strict();

const roleCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(/^[A-Za-z0-9_]+$/, "Invalid role code")
  .transform((v) => v.toUpperCase());

export const listUsersQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(100).optional(),
    roleCode: roleCodeSchema.optional(),
    isActive: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
  })
  .strict();

export const createUserSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    phone: z.string().trim().min(6).max(30).optional().nullable(),
    password: strongPasswordSchema,
    roleCode: roleCodeSchema,
    mustChangePassword: z.boolean().optional().default(true),
  })
  .strict();

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(6).max(30).optional().nullable(),
    roleCode: roleCodeSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: "At least one field must be provided for update",
  });

export const setUserPermissionOverridesSchema = z
  .object({
    overrides: z
      .array(
        z
          .object({
            permissionKey: z.string().min(3).max(80),
            effect: z.enum(["GRANT", "REVOKE"]),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type SetUserPermissionOverridesInput = z.infer<typeof setUserPermissionOverridesSchema>;
