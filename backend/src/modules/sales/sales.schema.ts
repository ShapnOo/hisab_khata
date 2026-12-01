import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const saleIdParamsSchema = z
  .object({
    saleId: z.string().uuid("Invalid sale ID"),
  })
  .strict();

export const listSalesQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    customerId: z.string().uuid().optional(),
    defaultSaleMode: z.enum(["SINGLE", "BULK"]).optional(),
    paymentStatus: z.enum(["PAID", "PARTIAL", "DUE"]).optional(),
    status: z.enum(["COMPLETED", "VOIDED"]).optional(),
    unpaidOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const createSaleItemSchema = z
  .object({
    productId: z.string().uuid("Valid product is required"),
    saleMode: z.enum(["SINGLE", "BULK"]),
    qty: z.coerce.number().finite().positive("Quantity must be greater than 0").max(99_999_999),
    unitPrice: z.coerce
      .number()
      .finite()
      .min(0, "Unit price cannot be negative")
      .max(99_999_999.99),
  })
  .strict();

export const createSaleSchema = z
  .object({
    customerId: z.string().uuid("Valid customer is required"),
    defaultSaleMode: z.enum(["SINGLE", "BULK"]),
    discountAmount: z.coerce
      .number()
      .finite()
      .min(0, "Discount cannot be negative")
      .max(99_999_999.99)
      .optional()
      .default(0),
    paidAmount: z.coerce
      .number()
      .finite()
      .min(0, "Paid amount cannot be negative")
      .max(99_999_999.99)
      .optional()
      .default(0),
    paymentMethod: z
      .enum(["CASH", "BKASH", "NAGAD", "BANK", "CARD"])
      .optional()
      .default("CASH"),
    referenceNo: z.string().trim().max(100).optional().nullable(),
    overrideCreditLimit: z.boolean().optional().default(false),
    notes: z.string().trim().max(1000).optional().nullable(),
    items: z
      .array(createSaleItemSchema)
      .min(1, "Add at least one product to create a sale")
      .max(100),
  })
  .strict();

export const voidSaleSchema = z
  .object({
    reason: z.string().trim().min(3, "Void reason must be at least 3 characters").max(500),
  })
  .strict();

export const returnSaleSchema = z
  .object({
    reason: z.string().trim().min(3, "Return reason must be at least 3 characters").max(500),
    items: z
      .array(
        z
          .object({
            saleItemId: z.string().uuid("Invalid sale item ID"),
            returnQty: z.coerce
              .number()
              .finite()
              .positive("Return quantity must be positive")
              .max(999_999),
          })
          .strict(),
      )
      .min(1, "Select at least one item to return")
      .max(100),
  })
  .strict();

export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type VoidSaleInput = z.infer<typeof voidSaleSchema>;
export type ReturnSaleInput = z.infer<typeof returnSaleSchema>;
