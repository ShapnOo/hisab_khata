import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from "./categories.schema.js";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./categories.service.js";

export async function listCategoriesHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListCategoriesQuery;
  const result = await listCategories(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function createCategoryHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateCategoryInput;
  const created = await createCategory(input, req);
  sendSuccess(res, created, 201);
}

export async function updateCategoryHandler(req: Request, res: Response): Promise<void> {
  const { categoryId } = req.params as unknown as { categoryId: string };
  const input = req.body as UpdateCategoryInput;
  const updated = await updateCategory(categoryId, input, req);
  sendSuccess(res, updated);
}

export async function deleteCategoryHandler(req: Request, res: Response): Promise<void> {
  const { categoryId } = req.params as unknown as { categoryId: string };
  const deleted = await deleteCategory(categoryId, req);
  sendSuccess(res, deleted);
}
