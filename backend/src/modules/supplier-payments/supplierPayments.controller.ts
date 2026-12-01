import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateSupplierPaymentInput,
  ListSupplierPaymentsQuery,
  VoidSupplierPaymentInput,
} from "./supplierPayments.schema.js";
import {
  createMultiReceiveSupplierPayment,
  getSupplierPaymentById,
  listSupplierPayments,
  voidSupplierPayment,
} from "./supplierPayments.service.js";

export async function listSupplierPaymentsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListSupplierPaymentsQuery;
  const result = await listSupplierPayments(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function getSupplierPaymentHandler(req: Request, res: Response): Promise<void> {
  const { paymentId } = req.params as unknown as { paymentId: string };
  const voucher = await getSupplierPaymentById(paymentId);
  sendSuccess(res, voucher);
}

export async function createSupplierPaymentHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateSupplierPaymentInput;
  const result = await createMultiReceiveSupplierPayment(input, req);
  res.status(result.statusCode).json(result.body);
}

export async function voidSupplierPaymentHandler(req: Request, res: Response): Promise<void> {
  const { paymentId } = req.params as unknown as { paymentId: string };
  const input = req.body as VoidSupplierPaymentInput;
  const updated = await voidSupplierPayment(paymentId, input, req);
  sendSuccess(res, updated);
}
