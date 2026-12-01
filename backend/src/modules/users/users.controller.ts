import type { Request, Response } from "express";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CreateUserInput,
  ListUsersQuery,
  SetUserPermissionOverridesInput,
  UpdateUserInput,
} from "./users.schema.js";
import {
  createUserAccount,
  listUsers,
  setUserPermissionOverrides,
  updateUserAccount,
} from "./users.service.js";

export async function listUsersHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListUsersQuery;
  const result = await listUsers(query);
  sendSuccess(res, result.items, 200, result.meta);
}

export async function createUserHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as CreateUserInput;
  const created = await createUserAccount(input, req);
  sendSuccess(res, created, 201);
}

export async function updateUserHandler(req: Request, res: Response): Promise<void> {
  const { userId } = req.params as unknown as { userId: string };
  const input = req.body as UpdateUserInput;
  const updated = await updateUserAccount(userId, input, req);
  sendSuccess(res, updated);
}

export async function setUserPermissionsHandler(req: Request, res: Response): Promise<void> {
  const { userId } = req.params as unknown as { userId: string };
  const input = req.body as SetUserPermissionOverridesInput;
  const result = await setUserPermissionOverrides(userId, input, req);
  sendSuccess(res, result);
}
