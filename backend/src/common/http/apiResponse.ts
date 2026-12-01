import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: PaginationMeta,
): Response {
  const payload: ApiSuccessEnvelope<T> = meta
    ? { success: true, data, meta }
    : { success: true, data };
  return res.status(statusCode).json(payload);
}

export function sendNoContent(res: Response): Response {
  return res.status(204).send();
}
