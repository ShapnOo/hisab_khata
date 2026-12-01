"use client";

import React, { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { PermissionCatalogItem, RoleRecord } from "@/types/api";

interface RolePermissionsMatrixProps {
  roles: RoleRecord[];
  catalog: PermissionCatalogItem[];
  canUpdate: boolean;
  saving: boolean;
  onSave: (roleId: string, permissionKeys: string[]) => void;
}

export function RolePermissionsMatrix({
  roles,
  catalog,
  canUpdate,
  saving,
  onSave,
}: RolePermissionsMatrixProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<string>(() => roles[0]?.id ?? "");
  const [draft, setDraft] = useState<Set<string>>(() => new Set(roles[0]?.permissions ?? []));

  const activeRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0],
    [roles, selectedRoleId],
  );

  const groupedCatalog = useMemo(() => {
    const groups = new Map<string, PermissionCatalogItem[]>();
    for (const item of catalog) {
      const list = groups.get(item.module) ?? [];
      list.push(item);
      groups.set(item.module, list);
    }
    return Array.from(groups.entries());
  }, [catalog]);

  const handleSelectRole = (role: RoleRecord) => {
    setSelectedRoleId(role.id);
    setDraft(new Set(role.permissions));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
      <Card className="p-3 space-y-1.5 h-fit">
        <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
          System Roles
        </div>
        {roles.map((r) => {
          const selected = activeRole?.id === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => handleSelectRole(r)}
              className={`w-full text-left p-3 rounded-xl border transition-all ${
                selected
                  ? "bg-primary/10 border-primary/40 text-primary"
                  : "border-transparent hover:bg-muted/60 text-foreground"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold">{r.name}</span>
                <Badge variant="neutral">{r.permissions.length}</Badge>
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{r.code}</div>
            </button>
          );
        })}
      </Card>

      <Card className="lg:col-span-3 p-5 space-y-4">
        {activeRole && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/60">
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  {activeRole.name} ({activeRole.code})
                  {activeRole.code === "OWNER" && (
                    <Badge variant="amber">
                      <Lock className="size-2.5" /> Locked Full Access
                    </Badge>
                  )}
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">{activeRole.description}</p>
              </div>

              {canUpdate && activeRole.code !== "OWNER" && (
                <Button
                  size="sm"
                  loading={saving}
                  onClick={() => onSave(activeRole.id, Array.from(draft))}
                >
                  Save Role Permissions
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {groupedCatalog.map(([modName, perms]) => (
                <div
                  key={modName}
                  className="rounded-xl border border-border/70 p-3.5 bg-muted/20 space-y-2"
                >
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                    {modName}
                  </div>
                  <div className="space-y-1.5">
                    {perms.map((p) => {
                      const checked = activeRole.code === "OWNER" || draft.has(p.key);
                      const disabled = !canUpdate || activeRole.code === "OWNER";
                      return (
                        <label
                          key={p.key}
                          className="flex items-start gap-2.5 text-xs cursor-pointer select-none"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={(e) => {
                              const next = new Set(draft);
                              if (e.target.checked) next.add(p.key);
                              else next.delete(p.key);
                              setDraft(next);
                            }}
                            className="mt-0.5 size-3.5"
                          />
                          <div>
                            <div className="font-semibold text-foreground">{p.key}</div>
                            <div className="text-[10px] text-muted-foreground">{p.description}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
