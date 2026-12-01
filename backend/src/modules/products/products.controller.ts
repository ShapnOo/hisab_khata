import type { Request, Response } from "express";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateProductInput,
  ListProductsQuery,
  UpdateProductInput,
} from "./products.schema.js";
import {
  createProduct,
  getProductById,
  listProducts,
  updateProduct,
} from "./products.service.js";

export async function listProductsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListProductsQuery;
  const canViewCost = Boolean(req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST));
  const result = await listProducts(query, canViewCost);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function getProductHandler(req: Request, res: Response): Promise<void> {
  const { productId } = req.params as unknown as { productId: string };
  const canViewCost = Boolean(req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST));
  const item = await getProductById(productId, canViewCost);
  sendSuccess(res, item);
}

export async function createProductHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateProductInput;
  const canViewCost = Boolean(req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST));
  const created = await createProduct(input, canViewCost, req);
  sendSuccess(res, created, 201);
}

export async function updateProductHandler(req: Request, res: Response): Promise<void> {
  const { productId } = req.params as unknown as { productId: string };
  const input = req.body as UpdateProductInput;
  const canViewCost = Boolean(req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST));
  const updated = await updateProduct(productId, input, canViewCost, req);
  sendSuccess(res, updated);
}
