import type {
  AuditLogRecord,
  AuthUser,
  PermissionCatalogItem,
  RoleCode,
  RoleRecord,
  UserRecord,
} from "@/types/api";
import { apiRequest } from "./apiClient";

export const authService = {
  async login(payload: { email: string; password: string }, signal?: AbortSignal) {
    const res = await apiRequest<{
      user: AuthUser;
      accessToken: string;
      expiresIn: number;
    }>("/api/v1/auth/login", {
      method: "POST",
      body: payload,
      skipAuthRefresh: true,
      signal,
    });
    return res.data;
  },

  async me(signal?: AbortSignal) {
    const res = await apiRequest<AuthUser>("/api/v1/auth/me", { signal });
    return res.data;
  },

  async logout() {
    await apiRequest<void>("/api/v1/auth/logout", {
      method: "POST",
      skipAuthRefresh: true,
    });
  },

  async changePassword(payload: { currentPassword: string; newPassword: string }) {
    const res = await apiRequest<{ updated: boolean }>("/api/v1/auth/change-password", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },
};

export const usersService = {
  async list(params: { page?: number; limit?: number; search?: string; roleCode?: string }) {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set("page", String(params.page));
    if (params.limit) searchParams.set("limit", String(params.limit));
    if (params.search) searchParams.set("search", params.search);
    if (params.roleCode) searchParams.set("roleCode", params.roleCode);
    const qs = searchParams.toString();
    return apiRequest<UserRecord[]>(`/api/v1/users${qs ? `?${qs}` : ""}`);
  },

  async create(payload: {
    name: string;
    email: string;
    phone?: string | null;
    password: string;
    roleCode: RoleCode;
    mustChangePassword?: boolean;
  }) {
    const res = await apiRequest<UserRecord>("/api/v1/users", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async update(
    userId: string,
    payload: { name?: string; phone?: string | null; roleCode?: RoleCode; isActive?: boolean },
  ) {
    const res = await apiRequest<UserRecord>(`/api/v1/users/${userId}`, {
      method: "PATCH",
      body: payload,
    });
    return res.data;
  },

  async setOverrides(
    userId: string,
    overrides: Array<{ permissionKey: string; effect: "GRANT" | "REVOKE" }>,
  ) {
    const res = await apiRequest<{
      userId: string;
      effectivePermissions: string[];
    }>(`/api/v1/users/${userId}/permissions`, {
      method: "PUT",
      body: { overrides },
    });
    return res.data;
  },

  async listRoles() {
    const res = await apiRequest<{
      roles: RoleRecord[];
      permissionsCatalog: PermissionCatalogItem[];
    }>("/api/v1/roles");
    return res.data;
  },

  async createRole(payload: {
    name: string;
    code: string;
    description?: string | null;
    permissionKeys?: string[];
  }) {
    const res = await apiRequest<RoleRecord>("/api/v1/roles", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async updateRolePermissions(roleId: string, permissionKeys: string[]) {
    const res = await apiRequest<RoleRecord>(`/api/v1/roles/${roleId}/permissions`, {
      method: "PATCH",
      body: { permissionKeys },
    });
    return res.data;
  },

  async deleteRole(roleId: string) {
    const res = await apiRequest<{ deleted: boolean; id: string }>(`/api/v1/roles/${roleId}`, {
      method: "DELETE",
    });
    return res.data;
  },
};

export const auditService = {
  async list(params: {
    page?: number;
    limit?: number;
    severity?: string;
    action?: string;
    from?: string;
    to?: string;
  }) {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set("page", String(params.page));
    if (params.limit) searchParams.set("limit", String(params.limit));
    if (params.severity) searchParams.set("severity", params.severity);
    if (params.action) searchParams.set("action", params.action);
    if (params.from) searchParams.set("from", `${params.from}T00:00:00.000Z`);
    if (params.to) searchParams.set("to", `${params.to}T23:59:59.999Z`);
    const qs = searchParams.toString();
    return apiRequest<AuditLogRecord[]>(`/api/v1/audit-logs${qs ? `?${qs}` : ""}`);
  },
};

export * from "./products.service";
export * from "./purchases.service";
export * from "./customers.service";
export * from "./sales.service";
