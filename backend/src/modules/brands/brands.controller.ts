import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type { CreateBrandInput, ListBrandsQuery, UpdateBrandInput } from "./brands.schema.js";
import { createBrand, deleteBrand, listBrands, updateBrand } from "./brands.service.js";

export async function listBrandsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListBrandsQuery;
  const result = await listBrands(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function createBrandHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateBrandInput;
  const created = await createBrand(input, req);
  sendSuccess(res, created, 201);
}

export async function updateBrandHandler(req: Request, res: Response): Promise<void> {
  const { brandId } = req.params as unknown as { brandId: string };
  const input = req.body as UpdateBrandInput;
  const updated = await updateBrand(brandId, input, req);
  sendSuccess(res, updated);
}

export async function deleteBrandHandler(req: Request, res: Response): Promise<void> {
  const { brandId } = req.params as unknown as { brandId: string };
  const deleted = await deleteBrand(brandId, req);
  sendSuccess(res, deleted);
}
