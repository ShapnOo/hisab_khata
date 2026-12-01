"use client";

import React, { useMemo, useState } from "react";
import { Lock, Plus, Search, Shield, Sparkles, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { NativeModal } from "@/components/shared/NativeModal";
import {
  getModuleTitle,
  getPermissionMeta,
} from "@/features/admin/permissionLabels";
import type { PermissionCatalogItem, RoleRecord } from "@/types/api";

interface RolePermissionsMatrixProps {
  roles: RoleRecord[];
  catalog: PermissionCatalogItem[];
  canUpdate: boolean;
  saving: boolean;
  creatingRole: boolean;
  deletingRole: boolean;
  onSave: (roleId: string, permissionKeys: string[]) => void;
  onCreateRole: (payload: {
    name: string;
    code: string;
    description?: string | null;
    permissionKeys?: string[];
  }) => Promise<RoleRecord>;
  onDeleteRole: (roleId: string) => void;
}

export function RolePermissionsMatrix({
  roles,
  catalog,
  canUpdate,
  saving,
  creatingRole,
  deletingRole,
  onSave,
  onCreateRole,
  onDeleteRole,
}: RolePermissionsMatrixProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<string>(() => roles[0]?.id ?? "");
  const [draft, setDraft] = useState<Set<string>>(() => new Set(roles[0]?.permissions ?? []));
  const [permSearch, setPermSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  // Create Role modal state
  const [roleName, setRoleName] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [roleCodeEdited, setRoleCodeEdited] = useState(false);
  const [roleDescription, setRoleDescription] = useState("");
  const [templateRoleId, setTemplateRoleId] = useState("");

  const activeRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0],
    [roles, selectedRoleId]
  );

  const systemRoles = useMemo(() => roles.filter((r) => r.isSystem), [roles]);
  const customRoles = useMemo(() => roles.filter((r) => !r.isSystem), [roles]);

  const groupedCatalog = useMemo(() => {
    const query = permSearch.trim().toLowerCase();
    const groups = new Map<string, PermissionCatalogItem[]>();
    for (const item of catalog) {
      const meta = getPermissionMeta(item.key, item.description);
      if (
        query &&
        !item.key.toLowerCase().includes(query) &&
        !meta.title.toLowerCase().includes(query) &&
        !meta.summary.toLowerCase().includes(query) &&
        !getModuleTitle(item.module).toLowerCase().includes(query)
      ) {
        continue;
      }
      const list = groups.get(item.module) ?? [];
      list.push(item);
      groups.set(item.module, list);
    }
    return Array.from(groups.entries());
  }, [catalog, permSearch]);

  const hasUnsavedChanges = useMemo(() => {
    if (!activeRole || activeRole.code === "OWNER") return false;
    const orig = new Set(activeRole.permissions);
    if (orig.size !== draft.size) return true;
    for (const k of draft) {
      if (!orig.has(k)) return true;
    }
    return false;
  }, [activeRole, draft]);

  const handleSelectRole = (role: RoleRecord) => {
    setSelectedRoleId(role.id);
    setDraft(new Set(role.permissions));
  };

  const togglePermission = (key: string) => {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleModuleAll = (items: PermissionCatalogItem[], selectAll: boolean) => {
    setDraft((prev) => {
      const next = new Set(prev);
      for (const item of items) {
        if (selectAll) next.add(item.key);
        else next.delete(item.key);
      }
      return next;
    });
  };

  const resetCreateForm = () => {
    setRoleName("");
    setRoleCode("");
    setRoleCodeEdited(false);
    setRoleDescription("");
    setTemplateRoleId("");
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const template = roles.find((r) => r.id === templateRoleId);
    const created = await onCreateRole({
      name: roleName.trim(),
      code: roleCode.trim().toUpperCase(),
      description: roleDescription.trim() || null,
      permissionKeys: template ? template.permissions : [],
    });
    setCreateOpen(false);
    resetCreateForm();
    handleSelectRole(created);
  };

  const isLockedOwner = activeRole?.code === "OWNER";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left Sidebar: System & Custom Roles */}
      <Card className="lg:col-span-3 p-3.5 space-y-4 h-fit">
        {canUpdate && (
          <Button
            size="sm"
            className="w-full"
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
          >
            <Plus className="size-3.5" />
            Create Custom Role
          </Button>
        )}

        <div className="space-y-1.5">
          <div className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
            System Roles ({systemRoles.length})
          </div>
          {systemRoles.map((r) => {
            const selected = activeRole?.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => handleSelectRole(r)}
                className={`w-full text-left p-3 rounded-xl border transition-all ${
                  selected
                    ? "bg-primary/10 border-primary/40 text-primary shadow-2xs"
                    : "border-transparent hover:bg-muted/60 text-foreground"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold truncate">{r.name}</span>
                  <Badge variant={selected ? "primary" : "neutral"}>{r.permissions.length}</Badge>
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">{r.code}</div>
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5 border-t border-border/60 pt-3">
          <div className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Sparkles className="size-3 text-primary" />
            Custom Roles ({customRoles.length})
          </div>
          {customRoles.length === 0 ? (
            <div className="px-2 py-2 text-[11px] text-muted-foreground">
              No custom roles yet. Create one for Accountant, Cashier, or Supervisor.
            </div>
          ) : (
            customRoles.map((r) => {
              const selected = activeRole?.id === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleSelectRole(r)}
                  className={`w-full text-left p-3 rounded-xl border transition-all ${
                    selected
                      ? "bg-primary/10 border-primary/40 text-primary shadow-2xs"
                      : "border-transparent hover:bg-muted/60 text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold truncate">{r.name}</span>
                    <Badge variant={selected ? "primary" : "neutral"}>{r.permissions.length}</Badge>
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">{r.code}</div>
                </button>
              );
            })
          )}
        </div>
      </Card>

      {/* Right: Permission Matrix */}
      <Card className="lg:col-span-9 p-5 space-y-4">
        {activeRole && (
          <>
            <div className="flex flex-col gap-3 pb-4 border-b border-border/60">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold flex flex-wrap items-center gap-2">
                    <Shield className="size-4 text-primary" />
                    {activeRole.name}
                    <Badge variant="neutral" className="font-mono">
                      {activeRole.code}
                    </Badge>
                    {isLockedOwner ? (
                      <Badge variant="amber">
                        <Lock className="size-2.5" /> Locked Full Access
                      </Badge>
                    ) : !activeRole.isSystem ? (
                      <Badge variant="info">Custom Role</Badge>
                    ) : null}
                    {hasUnsavedChanges && (
                      <Badge variant="warning">Unsaved changes</Badge>
                    )}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {activeRole.description || "Custom role permission profile."}
                  </p>
                </div>

                {canUpdate && !isLockedOwner && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!activeRole.isSystem && (
                      <Button
                        variant="destructive"
                        size="sm"
                        loading={deletingRole}
                        onClick={() => onDeleteRole(activeRole.id)}
                      >
                        <Trash2 className="size-3.5" />
                        Delete Role
                      </Button>
                    )}
                    <Button
                      size="sm"
                      loading={saving}
                      disabled={!hasUnsavedChanges}
                      onClick={() => onSave(activeRole.id, Array.from(draft))}
                    >
                      Save Permissions ({draft.size})
                    </Button>
                  </div>
                )}
              </div>

              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  placeholder="Search modules or permissions..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>

            {groupedCatalog.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No permissions matched &ldquo;{permSearch}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {groupedCatalog.map(([mod, items]) => {
                  const selectedCount = items.filter((it) => draft.has(it.key)).length;
                  const allSelected = selectedCount === items.length;
                  const readOnly = !canUpdate || isLockedOwner;

                  return (
                    <div
                      key={mod}
                      className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-primary">
                            {getModuleTitle(mod)}
                          </span>
                          <Badge variant="neutral">
                            {selectedCount}/{items.length}
                          </Badge>
                        </div>

                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => toggleModuleAll(items, !allSelected)}
                            className="text-[11px] font-semibold text-primary hover:underline"
                          >
                            {allSelected ? "Clear all" : "Select all"}
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        {items.map((item) => {
                          const checked = isLockedOwner || draft.has(item.key);
                          const meta = getPermissionMeta(item.key, item.description);

                          return (
                            <label
                              key={item.key}
                              className={`flex items-start gap-2.5 rounded-lg border px-2.5 py-2 transition-colors ${
                                readOnly ? "cursor-default" : "cursor-pointer hover:bg-card"
                              } ${
                                checked
                                  ? "border-primary/25 bg-card"
                                  : "border-border/50 bg-card/50"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={readOnly}
                                onChange={() => togglePermission(item.key)}
                                className="mt-0.5 size-4 rounded border-border accent-primary"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-foreground">
                                    {meta.title}
                                  </span>
                                  <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                                    {item.key}
                                  </span>
                                </div>
                                <div className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                                  {meta.summary}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </Card>

      {/* Create Custom Role Modal */}
      <NativeModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Custom Role"
        subtitle="Define a tailored role such as Accountant, Cashier, or Godown Keeper."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldWrapper label="Role Name" htmlFor="new-role-name" required>
              <Input
                id="new-role-name"
                required
                minLength={2}
                maxLength={60}
                value={roleName}
                onChange={(e) => {
                  const val = e.target.value;
                  setRoleName(val);
                  if (!roleCodeEdited) {
                    setRoleCode(
                      val
                        .trim()
                        .toUpperCase()
                        .replace(/[^A-Z0-9]+/g, "_")
                        .replace(/^_+|_+$/g, "")
                        .slice(0, 32)
                    );
                  }
                }}
                placeholder="e.g. Store Accountant"
              />
            </FieldWrapper>

            <FieldWrapper
              label="Role Code"
              htmlFor="new-role-code"
              hint="Uppercase letters, numbers & underscores"
              required
            >
              <Input
                id="new-role-code"
                required
                minLength={2}
                maxLength={32}
                value={roleCode}
                onChange={(e) => {
                  setRoleCodeEdited(true);
                  setRoleCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""));
                }}
                placeholder="e.g. ACCOUNTANT"
                className="font-mono"
              />
            </FieldWrapper>
          </div>

          <FieldWrapper label="Copy Initial Permissions From (Optional)" htmlFor="role-template">
            <Select
              id="role-template"
              value={templateRoleId}
              onChange={(e) => setTemplateRoleId(e.target.value)}
            >
              <option value="">Start with 0 permissions (blank slate)</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.code}) — {r.permissions.length} permissions
                </option>
              ))}
            </Select>
          </FieldWrapper>

          <FieldWrapper label="Description (Optional)" htmlFor="new-role-desc">
            <Textarea
              id="new-role-desc"
              rows={2}
              value={roleDescription}
              onChange={(e) => setRoleDescription(e.target.value)}
              placeholder="Briefly describe what this role is responsible for..."
            />
          </FieldWrapper>

          <div className="pt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={creatingRole}>
              Create Role
            </Button>
          </div>
        </form>
      </NativeModal>
    </div>
  );
}
