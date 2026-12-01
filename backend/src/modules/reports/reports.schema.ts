import { z } from "zod";

export const profitVarianceQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    saleMode: z.enum(["SINGLE", "BULK"]).optional(),
  })
  .strict();

export type ProfitVarianceQuery = z.infer<typeof profitVarianceQuerySchema>;
