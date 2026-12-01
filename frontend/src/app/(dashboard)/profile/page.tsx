"use client";

import React, { useState } from "react";
import { KeyRound, Shield, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { FieldWrapper, Input } from "@/components/ui/FormField";
import { useAuth } from "@/hooks/useAuth";
import { authService } from "@/services";
import { ApiClientError } from "@/services/apiClient";

export default function ProfilePage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <UserCheck className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-foreground">{user?.name}</h2>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <Badge variant="primary" className="ml-auto">
              <Shield className="size-3" /> {user?.roleCode}
            </Badge>
          </div>

          <div className="border-t border-border/60 pt-3">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground mb-2">
              Effective Permissions ({user?.permissions.length ?? 0})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(user?.permissions ?? []).map((perm) => (
                <Badge key={perm} variant="neutral" className="rounded-md font-semibold">
                  {perm}
                </Badge>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card id="change-password">
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <KeyRound className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-foreground">Change Password</h2>
              <p className="text-[11px] text-muted-foreground">
                Updating your password revokes all other active sessions automatically.
              </p>
            </div>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-3">
            <FieldWrapper label="Current Password" htmlFor="cur-pw" required>
              <Input
                id="cur-pw"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </FieldWrapper>

            <FieldWrapper
              label="New Password"
              htmlFor="new-pw"
              hint="Minimum 12 characters with uppercase, lowercase, and at least one number."
              required
            >
              <Input
                id="new-pw"
                type="password"
                autoComplete="new-password"
                minLength={12}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </FieldWrapper>

            <Button type="submit" loading={submitting}>
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
