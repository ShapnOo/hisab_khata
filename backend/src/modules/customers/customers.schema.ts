import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const customerIdParamsSchema = z
  .object({
    customerId: z.string().uuid("Invalid customer ID"),
  })
  .strict();

export const listCustomersQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    customerType: z.enum(["RETAIL", "WHOLESALE", "BOTH"]).optional(),
    activeOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    isActive: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    withDueOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
  })
  .strict();

export const customerLedgerQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const createCustomerSchema = z
  .object({
    name: z.string().trim().min(1, "Customer name is required").max(140),
    phone: z.string().trim().max(30).optional().nullable(),
    customerType: z.enum(["RETAIL", "WHOLESALE", "BOTH"]).optional().default("RETAIL"),
    address: z.string().trim().max(500).optional().nullable(),
    creditLimit: z.coerce.number().finite().min(0).max(99_999_999.99).optional().nullable(),
    openingDue: z.coerce.number().finite().min(0).max(99_999_999.99).optional().default(0),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(1).max(140).optional(),
    phone: z.string().trim().max(30).optional().nullable(),
    customerType: z.enum(["RETAIL", "WHOLESALE", "BOTH"]).optional(),
    address: z.string().trim().max(500).optional().nullable(),
    creditLimit: z.coerce.number().finite().min(0).max(99_999_999.99).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: "At least one field must be provided",
  });

export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;
export type CustomerLedgerQuery = z.infer<typeof customerLedgerQuerySchema>;
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
