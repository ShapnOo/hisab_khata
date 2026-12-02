"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services";
import type { AuthUser } from "@/types/api";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  hasPermission: (permissionKey: string) => boolean;
  logout: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const isLoginPage = pathname === "/login";

  const { data, isLoading, isError } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => authService.me(),
    enabled: !isLoginPage,
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!isLoginPage && isError) {
      router.replace("/login?reauth=1");
    }
  }, [isError, isLoginPage, router]);

  const user = data ?? null;

  const hasPermission = useCallback(
    (permissionKey: string) => {
      if (!user) return false;
      if (user.roleCode === "OWNER") return true;
      return user.permissions.includes(permissionKey);
    },
    [user],
  );

  const setUser = useCallback(
    (nextUser: AuthUser | null) => {
      queryClient.setQueryData(["auth", "me"], nextUser);
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Even if session/CSRF already expired, force client-side re-auth & cookie cleanup
    } finally {
      queryClient.clear();
      router.replace("/login?reauth=1");
    }
  }, [queryClient, router]);

  return (
    <AuthContext.Provider value={{ user, isLoading, hasPermission, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

export type ThemeMode = "light" | "dark";

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    const syncFromDomOrSystem = () => {
      const stored = localStorage.getItem("hk_theme");
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const resolved: ThemeMode =
        stored === "dark" || stored === "light" ? stored : systemDark ? "dark" : "light";

      setTheme(resolved);
      document.documentElement.classList.toggle("dark", resolved === "dark");
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) {
        meta.setAttribute("content", stored === "dark" || stored === "light" ? stored : "light dark");
      }
    };

    syncFromDomOrSystem();

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      if (!localStorage.getItem("hk_theme")) {
        syncFromDomOrSystem();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "hk_theme") {
        syncFromDomOrSystem();
      }
    };

    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const systemMode: ThemeMode = systemDark ? "dark" : "light";
    const nextMode: ThemeMode = theme === "dark" ? "light" : "dark";

    if (nextMode === systemMode) {
      localStorage.removeItem("hk_theme");
    } else {
      localStorage.setItem("hk_theme", nextMode);
    }

    setTheme(nextMode);
    document.documentElement.classList.toggle("dark", nextMode === "dark");
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute("content", nextMode === systemMode ? "light dark" : nextMode);
    }
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return ctx;
}
