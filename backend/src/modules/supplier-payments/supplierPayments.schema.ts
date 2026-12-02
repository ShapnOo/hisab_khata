import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const supplierPaymentIdParamsSchema = z
  .object({
    paymentId: z.string().uuid("Invalid payment ID"),
  })
  .strict();

export const supplierPaymentAttachmentParamsSchema = z
  .object({
    paymentId: z.string().uuid("Invalid payment ID"),
    attachmentId: z.string().uuid("Invalid attachment ID"),
  })
  .strict();

export const listSupplierPaymentsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    supplierId: z.string().uuid().optional(),
    paymentMethod: z.enum(["CASH", "BKASH", "NAGAD", "BANK", "CARD"]).optional(),
    status: z.enum(["COMPLETED", "VOIDED"]).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const supplierPaymentAllocationInputSchema = z
  .object({
    purchaseId: z.string().uuid("Valid purchase receive ID is required"),
    amount: z.coerce.number().finite().positive("Allocated amount must be greater than 0").max(99_999_999),
  })
  .strict();

export const createSupplierPaymentSchema = z
  .object({
    supplierId: z.string().uuid("Valid supplier is required"),
    paymentMethod: z
      .enum(["CASH", "BKASH", "NAGAD", "BANK", "CARD"])
      .optional()
      .default("CASH"),
    referenceNo: z.string().trim().max(100).optional().nullable(),
    paidAt: z.string().datetime().optional(),
    notes: z.string().trim().max(500).optional().nullable(),
    allocations: z
      .array(supplierPaymentAllocationInputSchema)
      .min(1, "Select at least one receive to pay")
      .max(100)
      .refine(
        (items) => new Set(items.map((i) => i.purchaseId)).size === items.length,
        "Duplicate receive IDs are not allowed in a single payment voucher",
      ),
  })
  .strict();

export const voidSupplierPaymentSchema = z
  .object({
    reason: z.string().trim().min(3, "Void reason must be at least 3 characters").max(500),
    password: z.string().min(1, "Account password is required").max(200),
  })
  .strict();

export type ListSupplierPaymentsQuery = z.infer<typeof listSupplierPaymentsQuerySchema>;
export type CreateSupplierPaymentInput = z.infer<typeof createSupplierPaymentSchema>;
export type VoidSupplierPaymentInput = z.infer<typeof voidSupplierPaymentSchema>;
