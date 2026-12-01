import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateSupplierInput,
  ListSuppliersQuery,
  SupplierLedgerQuery,
  UpdateSupplierInput,
} from "./suppliers.schema.js";
import {
  createSupplier,
  getSupplierLedger,
  listSuppliers,
  updateSupplier,
} from "./suppliers.service.js";

export async function listSuppliersHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListSuppliersQuery;
  const result = await listSuppliers(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function createSupplierHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateSupplierInput;
  const created = await createSupplier(input, req);
  sendSuccess(res, created, 201);
}

export async function updateSupplierHandler(req: Request, res: Response): Promise<void> {
  const { supplierId } = req.params as unknown as { supplierId: string };
  const input = req.body as UpdateSupplierInput;
  const updated = await updateSupplier(supplierId, input, req);
  sendSuccess(res, updated);
}

export async function getSupplierLedgerHandler(req: Request, res: Response): Promise<void> {
  const { supplierId } = req.params as unknown as { supplierId: string };
  const query = req.query as unknown as SupplierLedgerQuery;
  const ledger = await getSupplierLedger(supplierId, query);
  sendSuccess(res, ledger);
}
