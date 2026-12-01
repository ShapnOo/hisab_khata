"use client";

import React, { useState } from "react";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input, Select } from "@/components/ui/FormField";
import { NativeModal } from "@/components/shared/NativeModal";
import type { PermissionCatalogItem, RoleCode, RoleRecord, UserRecord } from "@/types/api";

export interface CreateUserModalProps {
  open: boolean;
  roles: RoleRecord[];
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    email: string;
    phone: string | null;
    password: string;
    roleCode: RoleCode;
  }) => void;
}

export function CreateUserModal({ open, roles, loading, onClose, onSubmit }: CreateUserModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleCode, setRoleCode] = useState<RoleCode>("STAFF");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || null,
      password,
      roleCode,
    });
  };

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title="Create New User Account"
      subtitle="Creates a Manager, Staff, or Owner account hashed with Argon2id."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        <FieldWrapper label="Full Name" htmlFor="create-name" required>
          <Input
            id="create-name"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rahim Store Manager"
          />
        </FieldWrapper>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FieldWrapper label="Email Address" htmlFor="create-email" required>
            <Input
              id="create-email"
              type="email"
              required
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@shop.local"
            />
          </FieldWrapper>

          <FieldWrapper label="Phone (Optional)" htmlFor="create-phone">
            <Input
              id="create-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
            />
          </FieldWrapper>
        </div>

        <FieldWrapper label="Account Role" htmlFor="create-role" required>
          <Select
            id="create-role"
            value={roleCode}
            onChange={(e) => setRoleCode(e.target.value as RoleCode)}
          >
            {roles.length > 0 ? (
              roles.map((r) => (
                <option key={r.id} value={r.code}>
                  {r.name} ({r.code}){r.description ? ` — ${r.description}` : ""}
                </option>
              ))
            ) : (
              <>
                <option value="STAFF">STAFF — POS Billing &amp; Customers</option>
                <option value="MANAGER">MANAGER — Operations</option>
                <option value="OWNER">OWNER — Full Admin</option>
              </>
            )}
          </Select>
        </FieldWrapper>

        <FieldWrapper
          label="Initial Password"
          htmlFor="create-password"
          hint="Minimum 12 characters with uppercase, lowercase, and at least one digit."
          required
        >
          <Input
            id="create-password"
            type={showPassword ? "text" : "password"}
            required
            minLength={12}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            rightSlot={
              <Button
                variant="ghost"
                size="xs"
                className="size-7 p-0"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              </Button>
            }
          />
        </FieldWrapper>

        <div className="pt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            Create Account
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}

export interface EditUserModalProps {
  user: UserRecord | null;
  roles: RoleRecord[];
  currentUserId?: string;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    userId: string;
    name: string;
    phone: string | null;
    roleCode: RoleCode;
    isActive: boolean;
  }) => void;
}

export function EditUserModal({
  user,
  roles,
  currentUserId,
  loading,
  onClose,
  onSubmit,
}: EditUserModalProps) {
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [roleCode, setRoleCode] = useState<RoleCode>(user?.roleCode ?? "STAFF");
  const [isActive, setIsActive] = useState(user?.isActive ?? true);

  return (
    <NativeModal
      open={Boolean(user)}
      onClose={onClose}
      title={`Edit User: ${user?.name ?? ""}`}
      subtitle="Disabling an account or changing its role revokes all active sessions immediately."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!user) return;
          onSubmit({
            userId: user.id,
            name: name.trim(),
            phone: phone.trim() || null,
            roleCode,
            isActive,
          });
        }}
        className="space-y-3.5 text-xs"
      >
        <FieldWrapper label="Full Name" htmlFor="edit-name" required>
          <Input
            id="edit-name"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FieldWrapper>

        <FieldWrapper label="Phone" htmlFor="edit-phone">
          <Input
            id="edit-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </FieldWrapper>

        <FieldWrapper label="Role" htmlFor="edit-role">
          <Select
            id="edit-role"
            disabled={user?.id === currentUserId}
            value={roleCode}
            onChange={(e) => setRoleCode(e.target.value as RoleCode)}
          >
            {roles.length > 0 ? (
              roles.map((r) => (
                <option key={r.id} value={r.code}>
                  {r.name} ({r.code})
                </option>
              ))
            ) : (
              <>
                <option value="STAFF">STAFF</option>
                <option value="MANAGER">MANAGER</option>
                <option value="OWNER">OWNER</option>
              </>
            )}
          </Select>
        </FieldWrapper>

        <label className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-muted/30 cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            disabled={user?.id === currentUserId}
            onChange={(e) => setIsActive(e.target.checked)}
            className="size-4"
          />
          <div>
            <div className="font-bold text-foreground">Account Active</div>
            <div className="text-[10px] text-muted-foreground">
              Unchecking disables login and invalidates all active tokens immediately.
            </div>
          </div>
        </label>

        <div className="pt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            Save Changes
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}

export interface UserOverridesModalProps {
  user: UserRecord | null;
  catalog: PermissionCatalogItem[];
  loading: boolean;
  onClose: () => void;
  onSave: (
    userId: string,
    overrides: Array<{ permissionKey: string; effect: "GRANT" | "REVOKE" }>,
  ) => void;
}

export function UserOverridesModal({
  user,
  catalog,
  loading,
  onClose,
  onSave,
}: UserOverridesModalProps) {
  const [draft, setDraft] = useState<Record<string, "DEFAULT" | "GRANT" | "REVOKE">>({});

  const handleSave = () => {
    if (!user) return;
    const overrides = Object.entries(draft)
      .filter(([, effect]) => effect !== "DEFAULT")
      .map(([permissionKey, effect]) => ({
        permissionKey,
        effect: effect as "GRANT" | "REVOKE",
      }));
    onSave(user.id, overrides);
  };

  return (
    <NativeModal
      open={Boolean(user)}
      onClose={onClose}
      title={`Permission Overrides: ${user?.name ?? ""}`}
      subtitle="Grant extra permissions or revoke default permissions for this specific user."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[55vh] overflow-y-auto pr-1">
          {catalog.map((p) => (
            <div
              key={p.key}
              className="p-2.5 rounded-xl border border-border/70 bg-muted/20 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-bold text-foreground truncate">{p.key}</div>
                <div className="text-[10px] text-muted-foreground truncate">{p.description}</div>
              </div>
              <Select
                value={draft[p.key] ?? "DEFAULT"}
                aria-label={`Override for ${p.key}`}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    [p.key]: e.target.value as "DEFAULT" | "GRANT" | "REVOKE",
                  }))
                }
                className="w-28 h-7 px-2 text-[10px] font-bold shrink-0"
              >
                <option value="DEFAULT">Role Default</option>
                <option value="GRANT">Force Grant</option>
                <option value="REVOKE">Force Revoke</option>
              </Select>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
          <span className="text-[10px] text-muted-foreground flex items-center gap-1">
            <CheckCircle2 className="size-3.5 text-success shrink-0" />
            Applied overrides take effect on the user&apos;s next request.
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" loading={loading} onClick={handleSave}>
              Apply Overrides
            </Button>
          </div>
        </div>
      </div>
    </NativeModal>
  );
}
