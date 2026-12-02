import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateProfitPaymentInput,
  ListPayableProfitReceivesQuery,
  ListProfitPaymentsQuery,
  VoidProfitPaymentInput,
} from "./profitPayments.schema.js";
import {
  addProfitPaymentAttachments,
  createProfitPayment,
  getProfitPaymentAttachmentFile,
  getProfitPaymentById,
  listPayableProfitReceives,
  listProfitPayments,
  voidProfitPayment,
} from "./profitPayments.service.js";

export async function listPayableProfitReceivesHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as unknown as ListPayableProfitReceivesQuery;
  const result = await listPayableProfitReceives(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function listProfitPaymentsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListProfitPaymentsQuery;
  const result = await listProfitPayments(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function createProfitPaymentHandler(req: Request, res: Response): Promise<void> {
  const body = req.body as CreateProfitPaymentInput;
  const created = await createProfitPayment(body, req.auth!.userId, req);
  sendSuccess(res, created, 201);
}

export async function getProfitPaymentHandler(req: Request, res: Response): Promise<void> {
  const { paymentId } = req.params as unknown as { paymentId: string };
  const detail = await getProfitPaymentById(paymentId);
  sendSuccess(res, detail);
}

export async function voidProfitPaymentHandler(req: Request, res: Response): Promise<void> {
  const { paymentId } = req.params as unknown as { paymentId: string };
  const body = req.body as VoidProfitPaymentInput;
  const updated = await voidProfitPayment(paymentId, body, req.auth!.userId, req);
  sendSuccess(res, updated);
}

export async function addProfitPaymentAttachmentsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { paymentId } = req.params as unknown as { paymentId: string };
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const added = await addProfitPaymentAttachments(paymentId, files, req);
  sendSuccess(res, added, 201);
}

export async function downloadProfitPaymentAttachmentHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { paymentId, attachmentId } = req.params as unknown as {
    paymentId: string;
    attachmentId: string;
  };
  const file = await getProfitPaymentAttachmentFile(paymentId, attachmentId);
  const disposition = req.query.download === "1" ? "attachment" : "inline";
  const safeName = file.originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_");
  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("Content-Disposition", `${disposition}; filename="${safeName}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(file.buffer);
}
