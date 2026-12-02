import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const billSubmissionIdParamsSchema = z
  .object({
    submissionId: z.string().uuid("Invalid bill submission ID"),
  })
  .strict();

export const listBillSubmissionsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().max(120).optional(),
    supplierId: z.string().uuid().optional(),
    status: z.enum(["SUBMITTED", "APPROVED", "PAID", "VOIDED"]).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const createBillSubmissionSchema = z
  .object({
    submissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format"),
    title: z.string().trim().max(160).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
    purchaseIds: z
      .array(z.string().uuid("Invalid purchase ID"))
      .min(1, "Select at least 1 stock-in receive")
      .max(100),
  })
  .strict();

export const updateBillSubmissionStatusSchema = z
  .object({
    status: z.enum(["APPROVED", "PAID"]),
  })
  .strict();

export const voidBillSubmissionSchema = z
  .object({
    reason: z.string().trim().min(3, "Void reason must be at least 3 characters").max(500),
  })
  .strict();

export type ListBillSubmissionsQuery = z.infer<typeof listBillSubmissionsQuerySchema>;
export type CreateBillSubmissionInput = z.infer<typeof createBillSubmissionSchema>;
export type UpdateBillSubmissionStatusInput = z.infer<typeof updateBillSubmissionStatusSchema>;
export type VoidBillSubmissionInput = z.infer<typeof voidBillSubmissionSchema>;
