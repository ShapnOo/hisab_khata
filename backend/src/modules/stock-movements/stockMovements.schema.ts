import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const listStockMovementsQuerySchema = paginationQuerySchema
  .extend({
    productId: z.string().uuid().optional(),
    movementType: z
      .enum(["PURCHASE_IN", "SALE_OUT", "SALE_VOID_IN", "PURCHASE_VOID_OUT", "ADJUSTMENT"])
      .optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export type ListStockMovementsQuery = z.infer<typeof listStockMovementsQuerySchema>;

export const adjustStockSchema = z
  .object({
    productId: z.string().uuid(),
    adjustmentKind: z.enum(["OPENING_STOCK", "STOCK_IN", "DAMAGE_OUT", "CORRECTION"]),
    qtyDelta: z.coerce
      .number()
      .refine((n) => Number.isFinite(n) && n !== 0, "Quantity change cannot be zero"),
    unitCost: z.coerce.number().min(0, "Unit cost cannot be negative").optional(),
    notes: z.string().trim().min(2, "Reason or note is required").max(500),
  })
  .strict();

export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
