import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type { CreateRoleInput, UpdateRolePermissionsInput } from "./roles.schema.js";
import {
  createCustomRole,
  deleteCustomRole,
  listRolesAndPermissions,
  updateRoleDefaultPermissions,
} from "./roles.service.js";

export async function listRolesHandler(_req: Request, res: Response): Promise<void> {
  const result = await listRolesAndPermissions();
  sendSuccess(res, result);
}

export async function createRoleHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateRoleInput;
  const result = await createCustomRole(input, req);
  sendSuccess(res, result, 201);
}

export async function updateRolePermissionsHandler(req: Request, res: Response): Promise<void> {
  const { roleId } = req.params as unknown as { roleId: string };
  const input = req.body as UpdateRolePermissionsInput;
  const result = await updateRoleDefaultPermissions(roleId, input, req);
  sendSuccess(res, result);
}

export async function deleteRoleHandler(req: Request, res: Response): Promise<void> {
  const { roleId } = req.params as unknown as { roleId: string };
  const result = await deleteCustomRole(roleId, req);
  sendSuccess(res, result);
}
