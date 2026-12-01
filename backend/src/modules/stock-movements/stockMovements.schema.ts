import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const listStockMovementsQuerySchema = paginationQuerySchema
  .extend({
    productId: z.string().uuid().optional(),
    movementType: z
      .enum(["PURCHASE_IN", "SALE_OUT", "SALE_VOID_IN", "PURCHASE_VOID_OUT", "ADJUSTMENT"])
      .optional(),
  })
  .strict();

export type ListStockMovementsQuery = z.infer<typeof listStockMovementsQuerySchema>;
