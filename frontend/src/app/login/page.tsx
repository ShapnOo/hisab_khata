"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Moon, ShieldCheck, Sun } from "lucide-react";
import { toast } from "sonner";
import { AuroraCanvas } from "@/components/auth/AuroraCanvas";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input } from "@/components/ui/FormField";
import { useAuth, useTheme } from "@/hooks/useAuth";
import { authService } from "@/services";
import { ApiClientError } from "@/services/apiClient";

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const result = await authService.login({ email: email.trim(), password });
      setUser(result.user);
      toast.success(`Welcome back, ${result.user.name}`);
      router.replace("/");
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "Unable to sign in right now. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 overflow-hidden">
      <AuroraCanvas theme={theme} />

      <Button
        variant="outline"
        size="icon"
        onClick={toggleTheme}
        aria-label="Toggle Light/Dark Theme"
        className="fixed top-5 right-5 z-20 size-10 bg-card/85 backdrop-blur-md shadow-md"
      >
        {theme === "dark" ? (
          <Sun className="size-4.5 text-amber-400" />
        ) : (
          <Moon className="size-4.5 text-primary" />
        )}
      </Button>

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-border/80 bg-card/90 backdrop-blur-xl shadow-2xl p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="size-10 rounded-xl bg-gradient-to-br from-primary to-primary-glow text-primary-foreground font-black text-base flex items-center justify-center shadow-[0_6px_18px_oklch(0.48_0.19_255/0.35)]">
            HK
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-foreground leading-tight">
              Hisab Khata
            </h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              Single • Bulk • Baki Platform
            </p>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-base font-bold text-foreground">Sign in to your account</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Secured with Argon2id, HttpOnly token cookies, and multi-user RBAC.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <FieldWrapper label="Email Address" htmlFor="login-email" required>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@hisabkhata.local"
              leftIcon={<Mail className="size-4" />}
              className="h-10"
            />
          </FieldWrapper>

          <FieldWrapper label="Password" htmlFor="login-password" required>
            <Input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              leftIcon={<Lock className="size-4" />}
              className="h-10"
              rightSlot={
                <Button
                  variant="ghost"
                  size="xs"
                  className="size-7 p-0"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </Button>
              }
            />
          </FieldWrapper>

          <Button type="submit" loading={submitting} className="w-full h-10 shadow-md">
            <span>{submitting ? "Signing In..." : "Sign In"}</span>
            <ArrowRight className="size-4" />
          </Button>
        </form>

        <div className="mt-6 pt-4 border-t border-border/60 flex items-center gap-2 text-[11px] text-muted-foreground">
          <ShieldCheck className="size-4 text-success shrink-0" />
          <span>Token rotation, CSRF protection &amp; brute-force lockout active.</span>
        </div>
      </div>
    </div>
  );
}
