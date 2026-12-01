"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus, Shield, ShieldAlert, UserCheck, UserX, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { RolePermissionsMatrix } from "@/features/admin/RolePermissionsMatrix";
import { CreateUserModal, EditUserModal, UserOverridesModal } from "@/features/admin/UserModals";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime } from "@/lib/utils";
import { usersService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { UserRecord } from "@/types/api";

export default function UsersManagementPage() {
  const queryClient = useQueryClient();
  const { user: currentUser, hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState<"users" | "roles">("users");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserRecord | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<UserRecord | null>(null);

  const canReadUsers = hasPermission("users:read");
  const canCreateUsers = hasPermission("users:create");
  const canUpdateUsers = hasPermission("users:update");
  const canManageOverrides = hasPermission("users:manage_permissions");
  const canReadRoles = hasPermission("roles:read");
  const canUpdateRoles = hasPermission("roles:update");

  const usersQuery = useQuery({
    queryKey: ["users", { page, search, roleFilter }],
    queryFn: () =>
      usersService.list({
        page,
        limit: 15,
        search: search.trim() || undefined,
        roleCode: roleFilter || undefined,
      }),
    enabled: canReadUsers,
  });

  const rolesQuery = useQuery({
    queryKey: ["roles"],
    queryFn: () => usersService.listRoles(),
    enabled: canReadRoles,
  });

  const rolesList = useMemo(() => rolesQuery.data?.roles ?? [], [rolesQuery.data]);
  const roleFilterOptions = useMemo(
    () =>
      rolesList.map((r) => ({
        value: r.code,
        label: r.name,
        sublabel: r.code,
      })),
    [rolesList]
  );

  const createRoleMutation = useMutation({
    mutationFn: usersService.createRole,
    onSuccess: (created) => {
      toast.success(`Role "${created.name}" created`);
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Failed to create role"),
  });

  const deleteRoleMutation = useMutation({
    mutationFn: usersService.deleteRole,
    onSuccess: () => {
      toast.success("Custom role deleted");
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Failed to delete role"),
  });

  const createMutation = useMutation({
    mutationFn: usersService.create,
    onSuccess: () => {
      toast.success("User account created");
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Failed to create user"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ userId, ...body }: Parameters<typeof usersService.update>[1] & { userId: string }) =>
      usersService.update(userId, body),
    onSuccess: () => {
      toast.success("User updated");
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Failed to update user"),
  });

  const overrideMutation = useMutation({
    mutationFn: ({
      userId,
      overrides,
    }: {
      userId: string;
      overrides: Array<{ permissionKey: string; effect: "GRANT" | "REVOKE" }>;
    }) => usersService.setOverrides(userId, overrides),
    onSuccess: () => {
      toast.success("Per-user permission overrides saved");
      setOverrideTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Failed to save overrides"),
  });

  const rolePermMutation = useMutation({
    mutationFn: ({ roleId, keys }: { roleId: string; keys: string[] }) =>
      usersService.updateRolePermissions(roleId, keys),
    onSuccess: () => {
      toast.success("Role default permissions updated");
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : "Failed to save role"),
  });

  if (!canReadUsers) {
    return (
      <Card className="p-8 text-center">
        <ShieldAlert className="size-8 text-destructive mx-auto mb-2" />
        <h2 className="text-sm font-bold">Access Denied</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Requires the <code>users:read</code> permission.
        </p>
      </Card>
    );
  }

  const columns: DataTableColumn<UserRecord>[] = [
    {
      key: "user",
      header: "User",
      render: (u) => (
        <div>
          <div className="font-bold text-foreground">{u.name}</div>
          <div className="text-[11px] text-muted-foreground">{u.email}</div>
          {u.phone && <div className="text-[10px] text-muted-foreground/80">{u.phone}</div>}
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => (
        <Badge variant={u.roleCode === "OWNER" ? "primary" : u.roleCode === "MANAGER" ? "info" : "neutral"}>
          <Shield className="size-2.5" /> {u.roleCode}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) =>
        u.isActive ? (
          <Badge variant="success">
            <UserCheck className="size-3" /> Active
          </Badge>
        ) : (
          <Badge variant="destructive">
            <UserX className="size-3" /> Disabled
          </Badge>
        ),
    },
    {
      key: "lastLogin",
      header: "Last Login",
      render: (u) => <span className="text-muted-foreground">{formatDateTime(u.lastLoginAt)}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (u) => (
        <div className="inline-flex items-center gap-1.5">
          {canUpdateUsers && (
            <Button variant="outline" size="xs" onClick={() => setEditTarget(u)}>
              <Pencil className="size-3" /> Edit
            </Button>
          )}
          {canManageOverrides && u.roleCode !== "OWNER" && (
            <Button variant="soft" size="xs" onClick={() => setOverrideTarget(u)}>
              <KeyRound className="size-3" /> Overrides
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Users}
        title="User Management & Multi-Account RBAC"
        subtitle="Manage Owner, Manager & Staff accounts, instant session revocation, and overrides."
        actions={
          <>
            <div className="inline-flex rounded-xl bg-muted p-1">
              <Button
                variant={activeTab === "users" ? "secondary" : "ghost"}
                size="xs"
                className={activeTab === "users" ? "bg-card shadow-2xs" : ""}
                onClick={() => setActiveTab("users")}
              >
                User Accounts
              </Button>
              {canReadRoles && (
                <Button
                  variant={activeTab === "roles" ? "secondary" : "ghost"}
                  size="xs"
                  className={activeTab === "roles" ? "bg-card shadow-2xs" : ""}
                  onClick={() => setActiveTab("roles")}
                >
                  Role Permission Matrix
                </Button>
              )}
            </div>
            {canCreateUsers && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="size-3.5" /> New User
              </Button>
            )}
          </>
        }
      />

      {activeTab === "users" ? (
        <DataTable
          ariaLabel="System users table"
          columns={columns}
          rows={usersQuery.data?.data ?? []}
          rowKey={(u) => u.id}
          isLoading={usersQuery.isLoading}
          emptyMessage="No matching users found."
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search by name or email..."
          filters={
            <SearchableSelect
              className="w-48"
              options={roleFilterOptions}
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
              placeholder="Filter by role..."
              ariaLabel="Filter users by role"
            />
          }
          pagination={usersQuery.data?.meta}
          onPageChange={setPage}
        />
      ) : (
        <RolePermissionsMatrix
          roles={rolesList}
          catalog={rolesQuery.data?.permissionsCatalog ?? []}
          canUpdate={canUpdateRoles}
          saving={rolePermMutation.isPending}
          creatingRole={createRoleMutation.isPending}
          deletingRole={deleteRoleMutation.isPending}
          onSave={(roleId, keys) => rolePermMutation.mutate({ roleId, keys })}
          onCreateRole={(payload) => createRoleMutation.mutateAsync(payload)}
          onDeleteRole={(roleId) => deleteRoleMutation.mutate(roleId)}
        />
      )}

      <CreateUserModal
        key={createOpen ? "open" : "closed"}
        open={createOpen}
        roles={rolesList}
        loading={createMutation.isPending}
        onClose={() => setCreateOpen(false)}
        onSubmit={(payload) => createMutation.mutate({ ...payload, mustChangePassword: true })}
      />
      <EditUserModal
        key={editTarget?.id ?? "none"}
        user={editTarget}
        roles={rolesList}
        currentUserId={currentUser?.id}
        loading={updateMutation.isPending}
        onClose={() => setEditTarget(null)}
        onSubmit={(payload) => updateMutation.mutate(payload)}
      />
      <UserOverridesModal
        key={overrideTarget?.id ?? "none"}
        user={overrideTarget}
        catalog={rolesQuery.data?.permissionsCatalog ?? []}
        loading={overrideMutation.isPending}
        onClose={() => setOverrideTarget(null)}
        onSave={(userId, overrides) => overrideMutation.mutate({ userId, overrides })}
      />
    </div>
  );
}
