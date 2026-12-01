import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreatePurchaseInput,
  ListPurchasesQuery,
  ReturnPurchaseInput,
  VoidPurchaseInput,
} from "./purchases.schema.js";
import {
  addAttachmentsToPurchase,
  createPurchaseWithStockIn,
  deletePurchaseAttachment,
  getPurchaseAttachmentBinary,
  getPurchaseById,
  listPurchases,
  returnPurchaseItems,
  voidPurchaseReceive,
} from "./purchases.service.js";

export async function listPurchasesHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListPurchasesQuery;
  const result = await listPurchases(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function getPurchaseHandler(req: Request, res: Response): Promise<void> {
  const { purchaseId } = req.params as unknown as { purchaseId: string };
  const purchase = await getPurchaseById(purchaseId);
  sendSuccess(res, purchase);
}

export async function createPurchaseHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreatePurchaseInput;
  const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
  const result = await createPurchaseWithStockIn(input, files, req);
  res.status(result.statusCode).json(result.body);
}

export async function addPurchaseAttachmentsHandler(req: Request, res: Response): Promise<void> {
  const { purchaseId } = req.params as unknown as { purchaseId: string };
  const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
  const result = await addAttachmentsToPurchase(purchaseId, files, req);
  res.status(result.statusCode).json(result.body);
}

export async function deletePurchaseAttachmentHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { purchaseId, attachmentId } = req.params as unknown as {
    purchaseId: string;
    attachmentId: string;
  };
  await deletePurchaseAttachment(purchaseId, attachmentId, req);
  sendSuccess(res, { deleted: true });
}

export async function downloadPurchaseAttachmentHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { purchaseId, attachmentId } = req.params as unknown as {
    purchaseId: string;
    attachmentId: string;
  };
  const file = await getPurchaseAttachmentBinary(purchaseId, attachmentId);

  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${file.originalFilename.replace(/"/g, "")}"`,
  );
  res.send(file.buffer);
}

export async function voidPurchaseHandler(req: Request, res: Response): Promise<void> {
  const { purchaseId } = req.params as unknown as { purchaseId: string };
  const input = req.body as VoidPurchaseInput;
  const updated = await voidPurchaseReceive(purchaseId, input, req);
  sendSuccess(res, updated);
}

export async function returnPurchaseHandler(req: Request, res: Response): Promise<void> {
  const { purchaseId } = req.params as unknown as { purchaseId: string };
  const input = req.body as ReturnPurchaseInput;
  const result = await returnPurchaseItems(purchaseId, input, req);
  res.status(result.statusCode).json(result.body);
}
