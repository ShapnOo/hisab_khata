import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type { UpdateRolePermissionsInput } from "./roles.schema.js";
import {
  listRolesAndPermissions,
  updateRoleDefaultPermissions,
} from "./roles.service.js";

export async function listRolesHandler(_req: Request, res: Response): Promise<void> {
  const result = await listRolesAndPermissions();
  sendSuccess(res, result);
}

export async function updateRolePermissionsHandler(req: Request, res: Response): Promise<void> {
  const { roleId } = req.params as unknown as { roleId: string };
  const input = req.body as UpdateRolePermissionsInput;
  const result = await updateRoleDefaultPermissions(roleId, input, req);
  sendSuccess(res, result);
}
