import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type { AuditLogsQuery } from "./audit.schema.js";
import { listAuditLogs } from "./audit.service.js";

export async function getAuditLogsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as AuditLogsQuery;
  const result = await listAuditLogs(query);
  sendSuccess(res, result.items, 200, result.meta);
}
