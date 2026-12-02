import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateSupplierPaymentInput,
  ListSupplierPaymentsQuery,
  VoidSupplierPaymentInput,
} from "./supplierPayments.schema.js";
import {
  addSupplierPaymentAttachments,
  createMultiReceiveSupplierPayment,
  getSupplierPaymentAttachmentFile,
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

export async function addSupplierPaymentAttachmentsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { paymentId } = req.params as unknown as { paymentId: string };
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const added = await addSupplierPaymentAttachments(paymentId, files, req);
  sendSuccess(res, added, 201);
}

export async function downloadSupplierPaymentAttachmentHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { paymentId, attachmentId } = req.params as unknown as {
    paymentId: string;
    attachmentId: string;
  };
  const file = await getSupplierPaymentAttachmentFile(paymentId, attachmentId);
  const disposition = req.query.download === "1" ? "attachment" : "inline";
  const safeName = file.originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_");
  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("Content-Disposition", `${disposition}; filename="${safeName}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(file.buffer);
}
