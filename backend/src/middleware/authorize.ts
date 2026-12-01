import type { NextFunction, Request, Response } from "express";
import type { PermissionKey } from "../common/constants/permissions.js";
import { ForbiddenError, UnauthorizedError } from "../common/errors/AppError.js";

export function authorize(...requiredPermissions: PermissionKey[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    const hasAll = requiredPermissions.every((perm) => req.auth!.permissions.has(perm));
    if (!hasAll) {
      next(
        new ForbiddenError(
          "You do not have permission to perform this action",
          "INSUFFICIENT_PERMISSIONS",
        ),
      );
      return;
    }

    next();
  };
}
