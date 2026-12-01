"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { FieldWrapper, Input } from "@/components/ui/FormField";
import {
  getModuleTitle,
  getPermissionMeta,
} from "@/features/admin/permissionLabels";
import { useAuth } from "@/hooks/useAuth";
import { authService } from "@/services";
import { ApiClientError } from "@/services/apiClient";

export default function ProfilePage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [permSearch, setPermSearch] = useState("");

  const initials = useMemo(() => {
    const parts = (user?.name ?? "U").trim().split(/\s+/);
    return parts
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join("");
  }, [user?.name]);

  const groupedPermissions = useMemo(() => {
    const query = permSearch.trim().toLowerCase();
    const groups = new Map<string, Array<{ key: string; title: string; summary: string }>>();

    for (const key of user?.permissions ?? []) {
      const [mod = "general"] = key.split(":");
      const meta = getPermissionMeta(key);
      if (
        query &&
        !key.toLowerCase().includes(query) &&
        !meta.title.toLowerCase().includes(query) &&
        !meta.summary.toLowerCase().includes(query) &&
        !getModuleTitle(mod).toLowerCase().includes(query)
      ) {
        continue;
      }
      const list = groups.get(mod) ?? [];
      list.push({ key, ...meta });
      groups.set(mod, list);
    }

    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [user?.permissions, permSearch]);

  const pwRules = useMemo(
    () => [
      { label: "At least 12 characters", met: newPassword.length >= 12 },
      { label: "Uppercase letter (A–Z)", met: /[A-Z]/.test(newPassword) },
      { label: "Lowercase letter (a–z)", met: /[a-z]/.test(newPassword) },
      { label: "At least one number (0–9)", met: /[0-9]/.test(newPassword) },
    ],
    [newPassword]
  );

  const handlePasswordChange = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      toast.success("Password updated and all other sessions revoked");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to update password");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Profile Banner */}
      <Card className="overflow-hidden border-border/70">
        <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent px-6 py-5 border-b border-border/60">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="size-14 rounded-2xl bg-primary text-primary-foreground font-extrabold text-lg flex items-center justify-center shadow-sm shrink-0">
                {initials}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-extrabold tracking-tight text-foreground">
                    {user?.name}
                  </h1>
                  <Badge variant="primary">
                    <Shield className="size-3" /> {user?.roleName || user?.roleCode}
                  </Badge>
                  <Badge variant="success">
                    <Sparkles className="size-3" /> Active Session
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="size-3.5" /> {user?.email}
                  </span>
                  {user?.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="size-3.5" /> {user.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-center">
              <div className="rounded-xl border border-border/70 bg-card px-4 py-2.5 text-center">
                <div className="text-lg font-extrabold text-primary">
                  {user?.permissions.length ?? 0}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Permissions
                </div>
              </div>
              <div className="rounded-xl border border-border/70 bg-card px-4 py-2.5 text-center">
                <div className="text-sm font-extrabold text-foreground">{user?.roleCode}</div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Role Code
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Grouped Permissions Explorer */}
        <Card className="xl:col-span-8">
          <CardContent className="space-y-4 pt-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <ShieldCheck className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-foreground">
                    Your Effective Access &amp; Capabilities
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    Resolved from your <span className="font-semibold">{user?.roleCode}</span> role
                    and any account-level overrides.
                  </p>
                </div>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  placeholder="Filter permissions..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>

            {groupedPermissions.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No permissions matched &ldquo;{permSearch}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {groupedPermissions.map(([mod, items]) => (
                  <div
                    key={mod}
                    className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-primary">
                        {getModuleTitle(mod)}
                      </span>
                      <Badge variant="neutral">{items.length}</Badge>
                    </div>
                    <div className="space-y-2">
                      {items.map((item) => (
                        <div
                          key={item.key}
                          className="flex items-start gap-2 rounded-lg bg-card px-2.5 py-2 border border-border/50"
                        >
                          <CheckCircle2 className="size-3.5 text-success shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                {item.title}
                              </span>
                              <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                                {item.key}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                              {item.summary}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Security & Password Card */}
        <Card id="change-password" className="xl:col-span-4 h-fit">
          <CardContent className="space-y-4 pt-5">
            <div className="flex items-center gap-2.5 border-b border-border/60 pb-3.5">
              <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <KeyRound className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-foreground">Password &amp; Security</h2>
                <p className="text-[11px] text-muted-foreground">
                  Rotate your password anytime; other sessions revoke automatically.
                </p>
              </div>
            </div>

            <form onSubmit={handlePasswordChange} className="space-y-3.5">
              <FieldWrapper label="Current Password" htmlFor="cur-pw" required>
                <div className="relative">
                  <Input
                    id="cur-pw"
                    type={showCurrentPw ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Toggle current password visibility"
                  >
                    {showCurrentPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </FieldWrapper>

              <FieldWrapper label="New Password" htmlFor="new-pw" required>
                <div className="relative">
                  <Input
                    id="new-pw"
                    type={showNewPw ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={12}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Toggle new password visibility"
                  >
                    {showNewPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </FieldWrapper>

              <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  <Lock className="size-3" /> Password Strength Rules
                </div>
                {pwRules.map((rule) => (
                  <div
                    key={rule.label}
                    className={`flex items-center gap-1.5 text-xs ${
                      rule.met ? "text-success font-medium" : "text-muted-foreground"
                    }`}
                  >
                    <CheckCircle2
                      className={`size-3.5 ${rule.met ? "text-success" : "opacity-30"}`}
                    />
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>

              <Button type="submit" className="w-full" loading={submitting}>
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
