import type { Request, Response } from "express";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateSaleInput,
  ListSalesQuery,
  ReturnSaleInput,
  VoidSaleInput,
} from "./sales.schema.js";
import {
  createDualModeSale,
  getSaleById,
  listSales,
  returnSaleItems,
  voidSale,
} from "./sales.service.js";

function canSeeProfit(req: Request): boolean {
  const perms = req.auth?.permissions;
  return Boolean(
    perms?.has(PERMISSIONS.REPORTS_VIEW_PROFIT) || perms?.has(PERMISSIONS.INVENTORY_VIEW_COST),
  );
}

export async function listSalesHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListSalesQuery;
  const result = await listSales(query, canSeeProfit(req));
  sendSuccess(res, result.items, 200, result.meta);
}

export async function getSaleHandler(req: Request, res: Response): Promise<void> {
  const { saleId } = req.params as unknown as { saleId: string };
  const detail = await getSaleById(saleId, canSeeProfit(req));
  sendSuccess(res, detail);
}

export async function createSaleHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateSaleInput;
  const result = await createDualModeSale(input, req);
  res.status(result.statusCode).json(result.body);
}

export async function voidSaleHandler(req: Request, res: Response): Promise<void> {
  const { saleId } = req.params as unknown as { saleId: string };
  const input = req.body as VoidSaleInput;
  const updated = await voidSale(saleId, input, req);
  sendSuccess(res, updated);
}

export async function returnSaleHandler(req: Request, res: Response): Promise<void> {
  const { saleId } = req.params as unknown as { saleId: string };
  const input = req.body as ReturnSaleInput;
  const result = await returnSaleItems(saleId, input, req);
  res.status(result.statusCode).json(result.body);
}
