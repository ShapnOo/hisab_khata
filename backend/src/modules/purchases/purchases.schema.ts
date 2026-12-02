import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const purchaseIdParamsSchema = z
  .object({
    purchaseId: z.string().uuid("Invalid purchase ID"),
  })
  .strict();

export const attachmentParamsSchema = z
  .object({
    purchaseId: z.string().uuid("Invalid purchase ID"),
    attachmentId: z.string().uuid("Invalid attachment ID"),
  })
  .strict();

export const listPurchasesQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    supplierId: z.string().uuid().optional(),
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

export const createPurchaseItemSchema = z
  .object({
    productId: z.string().uuid("Valid product is required"),
    qty: z.coerce.number().finite().positive("Quantity must be greater than 0").max(99_999_999),
    unitCost: z.coerce.number().finite().min(0, "Cost cannot be negative").max(99_999_999),
    suggestedSinglePrice: z.coerce
      .number()
      .finite()
      .min(0, "Single sale price cannot be negative")
      .max(99_999_999.99)
      .optional()
      .nullable(),
    suggestedBulkPrice: z.coerce
      .number()
      .finite()
      .min(0, "Wholesale price cannot be negative")
      .max(99_999_999.99)
      .optional()
      .nullable(),
  })
  .strict();

export const createPurchaseSchema = z
  .object({
    supplierId: z.string().uuid("Valid supplier is required"),
    purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format"),
    supplierInvoiceNo: z.string().trim().max(100).optional().nullable(),
    challanNo: z.string().trim().max(100).optional().nullable(),
    challanDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format")
      .optional()
      .nullable(),
    gatepassNo: z.string().trim().max(100).optional().nullable(),
    gatepassDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format")
      .optional()
      .nullable(),
    otherCostAmount: z.coerce
      .number()
      .finite()
      .min(0, "Other costing cannot be negative")
      .max(99_999_999)
      .optional()
      .default(0),
    otherCostNote: z.string().trim().max(255).optional().nullable(),
    paidAmount: z.coerce.number().finite().min(0).max(99_999_999).optional().default(0),
    paymentMethod: z
      .enum(["CASH", "BKASH", "NAGAD", "BANK", "CARD"])
      .optional()
      .default("CASH"),
    paymentReferenceNo: z.string().trim().max(100).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
    items: z
      .array(createPurchaseItemSchema)
      .min(1, "At least one product item is required")
      .max(100),
  })
  .strict();

export const voidPurchaseSchema = z
  .object({
    reason: z.string().trim().min(3, "Void reason must be at least 3 characters").max(500),
  })
  .strict();

export const returnPurchaseItemSchema = z
  .object({
    purchaseItemId: z.string().uuid("Invalid purchase item ID"),
    returnQty: z.coerce.number().finite().positive("Return quantity must be > 0").max(99_999_999),
  })
  .strict();

export const returnPurchaseSchema = z
  .object({
    reason: z.string().trim().min(2, "Return reason is required").max(500),
    items: z
      .array(returnPurchaseItemSchema)
      .min(1, "At least one item to return is required")
      .max(100),
  })
  .strict();

export type ListPurchasesQuery = z.infer<typeof listPurchasesQuerySchema>;
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
export type VoidPurchaseInput = z.infer<typeof voidPurchaseSchema>;
export type ReturnPurchaseInput = z.infer<typeof returnPurchaseSchema>;
