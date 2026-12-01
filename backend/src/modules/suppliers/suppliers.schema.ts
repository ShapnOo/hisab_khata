import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const supplierIdParamsSchema = z
  .object({
    supplierId: z.string().uuid("Invalid supplier ID"),
  })
  .strict();

export const listSuppliersQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    activeOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    isActive: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    withPayableOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
  })
  .strict();

export const supplierLedgerQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const createSupplierSchema = z
  .object({
    name: z.string().trim().min(1, "Supplier name is required").max(140),
    phone: z.string().trim().max(30).optional().nullable(),
    companyName: z.string().trim().max(160).optional().nullable(),
    address: z.string().trim().max(500).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
    openingPayable: z.coerce.number().finite().min(0).max(99_999_999.99).optional().default(0),
  })
  .strict();

export const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(1).max(140).optional(),
    phone: z.string().trim().max(30).optional().nullable(),
    companyName: z.string().trim().max(160).optional().nullable(),
    address: z.string().trim().max(500).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: "At least one field must be provided",
  });

export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;
export type SupplierLedgerQuery = z.infer<typeof supplierLedgerQuerySchema>;
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
