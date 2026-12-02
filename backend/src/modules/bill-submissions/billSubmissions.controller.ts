import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateBillSubmissionInput,
  ListBillSubmissionsQuery,
  UpdateBillSubmissionStatusInput,
  VoidBillSubmissionInput,
} from "./billSubmissions.schema.js";
import {
  createBillSubmission,
  getBillSubmissionById,
  listBillSubmissions,
  updateBillSubmissionStatus,
  voidBillSubmission,
} from "./billSubmissions.service.js";

export async function listBillSubmissionsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListBillSubmissionsQuery;
  const result = await listBillSubmissions(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function createBillSubmissionHandler(req: Request, res: Response): Promise<void> {
  const body = req.body as CreateBillSubmissionInput;
  const created = await createBillSubmission(body, req.auth!.userId, req);
  sendSuccess(res, created, 201);
}

export async function getBillSubmissionHandler(req: Request, res: Response): Promise<void> {
  const { submissionId } = req.params as { submissionId: string };
  const detail = await getBillSubmissionById(submissionId);
  sendSuccess(res, detail);
}

export async function updateBillSubmissionStatusHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { submissionId } = req.params as { submissionId: string };
  const body = req.body as UpdateBillSubmissionStatusInput;
  const updated = await updateBillSubmissionStatus(submissionId, body, req.auth!.userId, req);
  sendSuccess(res, updated);
}

export async function voidBillSubmissionHandler(req: Request, res: Response): Promise<void> {
  const { submissionId } = req.params as { submissionId: string };
  const body = req.body as VoidBillSubmissionInput;
  const updated = await voidBillSubmission(submissionId, body, req.auth!.userId, req);
  sendSuccess(res, updated);
}
