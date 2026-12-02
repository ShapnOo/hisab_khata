import { z } from "zod";

export const profitVarianceQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    saleMode: z.enum(["SINGLE", "BULK"]).optional(),
    limit: z.coerce.number().int().min(10).max(2000).optional(),
  })
  .strict();

export type ProfitVarianceQuery = z.infer<typeof profitVarianceQuerySchema>;

export const customerStatementQuerySchema = z
  .object({
    customerId: z.string().uuid().optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    saleMode: z.enum(["SINGLE", "BULK"]).optional(),
  })
  .strict();

export type CustomerStatementQuery = z.infer<typeof customerStatementQuerySchema>;
