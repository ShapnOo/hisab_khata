import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateCustomerPaymentInput,
  ListCustomerPaymentsQuery,
  VoidCustomerPaymentInput,
} from "./customerPayments.schema.js";
import {
  collectCustomerPayment,
  getCustomerPaymentById,
  listCustomerPayments,
  voidCustomerPayment,
} from "./customerPayments.service.js";

export async function listCustomerPaymentsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListCustomerPaymentsQuery;
  const result = await listCustomerPayments(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function getCustomerPaymentHandler(req: Request, res: Response): Promise<void> {
  const { paymentId } = req.params as unknown as { paymentId: string };
  const detail = await getCustomerPaymentById(paymentId);
  sendSuccess(res, detail);
}

export async function createCustomerPaymentHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateCustomerPaymentInput;
  const result = await collectCustomerPayment(input, req);
  res.status(result.statusCode).json(result.body);
}

export async function voidCustomerPaymentHandler(req: Request, res: Response): Promise<void> {
  const { paymentId } = req.params as unknown as { paymentId: string };
  const input = req.body as VoidCustomerPaymentInput;
  const updated = await voidCustomerPayment(paymentId, input, req);
  sendSuccess(res, updated);
}
