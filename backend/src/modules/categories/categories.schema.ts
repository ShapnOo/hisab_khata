import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const categoryIdParamsSchema = z
  .object({
    categoryId: z.string().uuid("Invalid category ID"),
  })
  .strict();

export const listCategoriesQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(100).optional(),
    parentId: z.string().uuid().optional(),
    onlyParents: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    onlySubcategories: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    activeOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    sortBy: z.enum(["newest", "oldest", "name_asc", "name_desc"]).default("newest"),
  })
  .strict();

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(1, "Category name is required").max(100),
    parentId: z.string().uuid("Invalid parent category ID").optional().nullable(),
    description: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    parentId: z.string().uuid("Invalid parent category ID").optional().nullable(),
    description: z.string().trim().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: "At least one field is required",
  });

export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
