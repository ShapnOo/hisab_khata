import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const productIdParamsSchema = z
  .object({
    productId: z.string().uuid("Invalid product ID"),
  })
  .strict();

const nonNegPrice = z.coerce
  .number()
  .finite()
  .min(0, "Price cannot be negative")
  .max(99_999_999.99);

const nonNegQty = z.coerce
  .number()
  .finite()
  .min(0, "Quantity cannot be negative")
  .max(99_999_999.999);

export const listProductsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    categoryId: z.string().uuid().optional(),
    subcategoryId: z.string().uuid().optional(),
    brandId: z.string().uuid().optional(),
    lowStockOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    activeOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    isActive: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    sortBy: z.enum(["newest", "oldest", "name_asc", "name_desc"]).default("newest"),
  })
  .strict();

export const createProductSchema = z
  .object({
    name: z.string().trim().min(1, "Product name is required").max(160),
    nameBn: z.string().trim().max(180).optional().nullable(),
    categoryId: z.string().uuid().optional().nullable(),
    subcategoryId: z.string().uuid().optional().nullable(),
    brandId: z.string().uuid().optional().nullable(),
    description: z.string().trim().max(1000).optional().nullable(),
    unitLabel: z.string().trim().min(1).max(24).optional().default("pc"),
    suggestedSinglePrice: nonNegPrice,
    suggestedBulkPrice: nonNegPrice,
    minSinglePrice: nonNegPrice.optional().nullable(),
    minBulkPrice: nonNegPrice.optional().nullable(),
    reorderLevel: nonNegQty.optional().default(5),
  })
  .strict();

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    nameBn: z.string().trim().max(180).optional().nullable(),
    categoryId: z.string().uuid().optional().nullable(),
    subcategoryId: z.string().uuid().optional().nullable(),
    brandId: z.string().uuid().optional().nullable(),
    description: z.string().trim().max(1000).optional().nullable(),
    unitLabel: z.string().trim().min(1).max(24).optional(),
    suggestedSinglePrice: nonNegPrice.optional(),
    suggestedBulkPrice: nonNegPrice.optional(),
    minSinglePrice: nonNegPrice.optional().nullable(),
    minBulkPrice: nonNegPrice.optional().nullable(),
    reorderLevel: nonNegQty.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: "At least one field must be provided for update",
  });

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
