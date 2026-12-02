import type { Request, Response } from "express";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type { AdjustStockInput, ListStockMovementsQuery } from "./stockMovements.schema.js";
import { adjustStock, listStockMovements } from "./stockMovements.service.js";

export async function listStockMovementsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListStockMovementsQuery;
  const canViewCost = Boolean(req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST));
  const result = await listStockMovements(query, canViewCost);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function adjustStockHandler(req: Request, res: Response): Promise<void> {
  const body = req.body as AdjustStockInput;
  const result = await adjustStock(body, req.auth!.userId, req);
  sendSuccess(res, result, 201);
}
