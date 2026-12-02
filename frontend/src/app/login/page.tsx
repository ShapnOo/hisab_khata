"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { AuroraCanvas } from "@/components/auth/AuroraCanvas";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input } from "@/components/ui/FormField";
import { useAuth, useTheme } from "@/hooks/useAuth";
import { authService } from "@/services";
import { ApiClientError } from "@/services/apiClient";

const LOGIN_EMAIL_KEY = "hk_login_email";
const LOGIN_ERROR_KEY = "hk_login_error";

function readSessionValue(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSessionValue(key: string, value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value === null) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      const savedEmail = readSessionValue(LOGIN_EMAIL_KEY);
      if (savedEmail) {
        setEmail((prev) => prev || savedEmail);
      }

      const savedError = readSessionValue(LOGIN_ERROR_KEY);
      if (savedError) {
        setErrorMsg(savedError);
      } else {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get("reauth") === "1") {
          setErrorMsg("Your session expired. Please sign in again.");
          // Clean ?reauth=1 from the address bar so refreshing /login doesn't keep showing it
          window.history.replaceState(null, "", "/login");
        }
      }
    });
  }, []);

  const updateError = (msg: string | null) => {
    setErrorMsg(msg);
    writeSessionValue(LOGIN_ERROR_KEY, msg);
  };

  const submitLogin = async () => {
    if (submitting) return;
    if (!email.trim() || !password) {
      updateError("Please enter both your email address and password.");
      return;
    }
    updateError(null);
    setSubmitting(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15_000);

    try {
      const trimmedEmail = email.trim();
      writeSessionValue(LOGIN_EMAIL_KEY, trimmedEmail);
      const result = await authService.login({ email: trimmedEmail, password }, controller.signal);

      // Verify that the browser actually stored the HttpOnly session cookie before redirecting
      try {
        const verifiedUser = await authService.me(controller.signal);
        setUser(verifiedUser);
      } catch (meErr) {
        if (meErr instanceof ApiClientError && meErr.status === 401) {
          throw new ApiClientError(
            "Sign-in succeeded, but your browser did not keep the session cookie. If accessing over HTTP (not HTTPS), set COOKIE_SECURE=false in backend/.env.",
            401,
            "SESSION_COOKIE_BLOCKED",
          );
        }
        setUser(result.user);
      }

      writeSessionValue(LOGIN_ERROR_KEY, null);
      toast.success(`Welcome back, ${result.user.name}`);
      router.replace("/");
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === "AbortError"
          ? "Login request timed out. Please verify the backend server is running."
          : err instanceof ApiClientError
            ? err.code && err.code !== "API_ERROR"
              ? `${err.message} (${err.code})`
              : err.message
            : err instanceof Error && err.message
              ? err.message
              : "Unable to sign in right now. Please try again.";
      updateError(msg);
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitLogin();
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

      <div className="relative z-10 w-full max-w-5xl rounded-3xl border border-border/80 bg-card/92 backdrop-blur-xl shadow-[0_24px_80px_rgba(15,23,42,0.16)] overflow-hidden grid lg:grid-cols-12">
        {/* Left Brand Showcase Panel */}
        <div className="lg:col-span-5 bg-gradient-to-br from-primary via-blue-600 to-indigo-700 text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-20 -right-20 size-56 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-16 size-64 rounded-full bg-indigo-400/20 blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-bold tracking-wide uppercase">
              <ShieldCheck className="size-3.5" />
              Enterprise POS &amp; Ledger
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                Hisab Khata
              </h1>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                Complete inventory control, Single &amp; Wholesale POS billing, Baki ledger, and real-time profit analytics.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-start gap-3 rounded-2xl bg-white/10 border border-white/15 p-3.5 backdrop-blur-sm">
                <div className="size-8 rounded-xl bg-white/15 grid place-items-center shrink-0">
                  <ShoppingBag className="size-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Dual-Mode POS &amp; Returns</p>
                  <p className="text-[11px] text-blue-100/80 mt-0.5">
                    Instant Single/Bulk pricing, barcode scan, and invoice &amp; supplier returns.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl bg-white/10 border border-white/15 p-3.5 backdrop-blur-sm">
                <div className="size-8 rounded-xl bg-white/15 grid place-items-center shrink-0">
                  <Wallet className="size-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Customer Baki &amp; Supplier Payables</p>
                  <p className="text-[11px] text-blue-100/80 mt-0.5">
                    FIFO/invoice payment allocation, credit limits, and challan attachments.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl bg-white/10 border border-white/15 p-3.5 backdrop-blur-sm">
                <div className="size-8 rounded-xl bg-white/15 grid place-items-center shrink-0">
                  <BarChart3 className="size-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Weighted Cost &amp; P&amp;L Reports</p>
                  <p className="text-[11px] text-blue-100/80 mt-0.5">
                    Landed purchase costing, price variance audits, and A4 print-ready reports.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-8 pt-4 border-t border-white/15 text-[11px] text-blue-100/80 flex items-center justify-between">
            <span>Developed by Tahmid Afsar Shapno</span>
            <span className="font-mono font-semibold">v1.0</span>
          </div>
        </div>

        {/* Right Sign-In Form Panel */}
        <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center">
          <div className="mb-6 flex justify-center">
            <BrandLogo variant="full" size="xl" showTagline />
          </div>

          <div className="mb-6">
            <h2 className="text-xl font-extrabold tracking-tight text-foreground">
              Sign in to your workspace
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Enter your credentials to access POS, inventory, and financial ledgers.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive break-words overflow-hidden"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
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
                onChange={(e) => {
                  setEmail(e.target.value);
                  writeSessionValue(LOGIN_EMAIL_KEY, e.target.value);
                }}
                placeholder="owner@hisabkhata.local"
                leftIcon={<Mail className="size-4" />}
                className="h-11 text-sm"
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
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) updateError(null);
                }}
                placeholder="Enter your password"
                leftIcon={<Lock className="size-4" />}
                className="h-11 text-sm"
                rightSlot={
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="size-8 p-0"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                }
              />
            </FieldWrapper>

            <Button
              type="button"
              onClick={() => void submitLogin()}
              loading={submitting}
              className="w-full h-11 text-sm font-bold shadow-md"
            >
              <span>{submitting ? "Signing In..." : "Sign In to Workspace"}</span>
              <ArrowRight className="size-4" />
            </Button>
          </form>

          <div className="mt-7 pt-5 border-t border-border/60 flex items-center gap-2.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 text-success shrink-0" />
            <span>Token rotation, double-submit CSRF protection &amp; brute-force lockout active.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
