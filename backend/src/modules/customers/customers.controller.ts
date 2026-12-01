import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateCustomerInput,
  CustomerLedgerQuery,
  ListCustomersQuery,
  UpdateCustomerInput,
} from "./customers.schema.js";
import {
  createCustomer,
  getCustomerLedger,
  listCustomers,
  updateCustomer,
} from "./customers.service.js";

export async function listCustomersHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListCustomersQuery;
  const result = await listCustomers(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function createCustomerHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateCustomerInput;
  const created = await createCustomer(input, req);
  sendSuccess(res, created, 201);
}

export async function updateCustomerHandler(req: Request, res: Response): Promise<void> {
  const { customerId } = req.params as unknown as { customerId: string };
  const input = req.body as UpdateCustomerInput;
  const updated = await updateCustomer(customerId, input, req);
  sendSuccess(res, updated);
}

export async function getCustomerLedgerHandler(req: Request, res: Response): Promise<void> {
  const { customerId } = req.params as unknown as { customerId: string };
  const query = req.query as unknown as CustomerLedgerQuery;
  const ledger = await getCustomerLedger(customerId, query);
  sendSuccess(res, ledger);
}
