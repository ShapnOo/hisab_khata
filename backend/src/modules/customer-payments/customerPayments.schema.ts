import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const customerPaymentIdParamsSchema = z
  .object({
    paymentId: z.string().uuid("Invalid customer payment ID"),
  })
  .strict();

export const listCustomerPaymentsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    customerId: z.string().uuid().optional(),
    paymentMethod: z.enum(["CASH", "BKASH", "NAGAD", "BANK", "CARD"]).optional(),
    status: z.enum(["COMPLETED", "VOIDED"]).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const customerPaymentAllocationInputSchema = z
  .object({
    saleId: z.string().uuid("Valid sale invoice ID is required"),
    amount: z.coerce
      .number()
      .finite()
      .positive("Allocated amount must be greater than 0")
      .max(99_999_999),
  })
  .strict();

export const createCustomerPaymentSchema = z
  .object({
    customerId: z.string().uuid("Valid customer is required"),
    paymentMethod: z
      .enum(["CASH", "BKASH", "NAGAD", "BANK", "CARD"])
      .optional()
      .default("CASH"),
    referenceNo: z.string().trim().max(100).optional().nullable(),
    paidAt: z.string().datetime().optional(),
    notes: z.string().trim().max(500).optional().nullable(),
    generalAmount: z.coerce.number().finite().min(0).max(99_999_999).optional().default(0),
    allocations: z
      .array(customerPaymentAllocationInputSchema)
      .max(100)
      .optional()
      .default([])
      .refine(
        (items) => new Set(items.map((i) => i.saleId)).size === items.length,
        "Duplicate invoice IDs are not allowed in a single Baki receipt",
      ),
  })
  .strict()
  .refine((val) => val.generalAmount > 0 || val.allocations.length > 0, {
    message: "Enter a general Baki collection amount or allocate to at least one invoice",
  });

export const voidCustomerPaymentSchema = z
  .object({
    reason: z.string().trim().min(3, "Void reason must be at least 3 characters").max(500),
    password: z.string().min(1, "Account password is required").max(200),
  })
  .strict();

export type ListCustomerPaymentsQuery = z.infer<typeof listCustomerPaymentsQuerySchema>;
export type CreateCustomerPaymentInput = z.infer<typeof createCustomerPaymentSchema>;
export type VoidCustomerPaymentInput = z.infer<typeof voidCustomerPaymentSchema>;
