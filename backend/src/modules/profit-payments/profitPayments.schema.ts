import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const profitPaymentIdParamsSchema = z
  .object({
    paymentId: z.string().uuid("Invalid profit payment ID"),
  })
  .strict();

export const profitPaymentAttachmentParamsSchema = z
  .object({
    paymentId: z.string().uuid("Invalid profit payment ID"),
    attachmentId: z.string().uuid("Invalid attachment ID"),
  })
  .strict();

export const listPayableProfitReceivesQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    supplierId: z.string().uuid().optional(),
    onlyUnpaid: z.coerce.boolean().optional(),
  })
  .strict();

export const listProfitPaymentsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    supplierId: z.string().uuid().optional(),
    paymentMethod: z.enum(["CASH", "BKASH", "NAGAD", "BANK", "CARD"]).optional(),
    status: z.enum(["COMPLETED", "VOIDED"]).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const profitPaymentAllocationInputSchema = z
  .object({
    purchaseId: z.string().uuid("Valid purchase receive ID is required"),
    amount: z.coerce
      .number()
      .finite()
      .positive("Allocated profit amount must be greater than 0")
      .max(99_999_999),
  })
  .strict();

export const createProfitPaymentSchema = z
  .object({
    paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format"),
    paymentMethod: z.enum(["CASH", "BKASH", "NAGAD", "BANK", "CARD"]).default("CASH"),
    referenceNo: z.string().trim().max(100).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
    allocations: z
      .array(profitPaymentAllocationInputSchema)
      .min(1, "Select at least one challan / receive to pay profit")
      .max(100)
      .refine(
        (items) => new Set(items.map((i) => i.purchaseId)).size === items.length,
        "Duplicate receive IDs are not allowed in a single profit payment",
      ),
  })
  .strict();

export const voidProfitPaymentSchema = z
  .object({
    reason: z.string().trim().min(3, "Void reason must be at least 3 characters").max(500),
  })
  .strict();

export type ListPayableProfitReceivesQuery = z.infer<typeof listPayableProfitReceivesQuerySchema>;
export type ListProfitPaymentsQuery = z.infer<typeof listProfitPaymentsQuerySchema>;
export type CreateProfitPaymentInput = z.infer<typeof createProfitPaymentSchema>;
export type VoidProfitPaymentInput = z.infer<typeof voidProfitPaymentSchema>;
