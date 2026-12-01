import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const brandIdParamsSchema = z
  .object({
    brandId: z.string().uuid("Invalid brand ID"),
  })
  .strict();

export const listBrandsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(100).optional(),
    activeOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
  })
  .strict();

export const createBrandSchema = z
  .object({
    name: z.string().trim().min(1, "Brand name is required").max(100),
    description: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const updateBrandSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: "At least one field is required",
  });

export type ListBrandsQuery = z.infer<typeof listBrandsQuerySchema>;
export type CreateBrandInput = z.infer<typeof createBrandSchema>;
export type UpdateBrandInput = z.infer<typeof updateBrandSchema>;
