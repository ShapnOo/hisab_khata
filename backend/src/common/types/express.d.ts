import type { PermissionKey, RoleCode } from "../constants/permissions.js";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  name: string;
  roleId: string;
  roleCode: RoleCode;
  sessionId: string;
  jti: string;
  authMethod: "bearer" | "cookie";
  permissions: Set<PermissionKey>;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthenticatedContext;
    }
  }
}

export {};
