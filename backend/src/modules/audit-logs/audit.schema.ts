import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const auditLogsQuerySchema = paginationQuerySchema
  .extend({
    actorId: z.string().uuid().optional(),
    action: z.string().trim().max(100).optional(),
    entityType: z.string().trim().max(60).optional(),
    severity: z.enum(["INFO", "WARN", "CRITICAL"]).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
  })
  .strict();

export type AuditLogsQuery = z.infer<typeof auditLogsQuerySchema>;
