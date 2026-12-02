"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppTopbar } from "@/components/layout/AppTopbar";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { useAuth } from "@/hooks/useAuth";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [overrideByRoute, setOverrideByRoute] = useState<{
    path: string;
    collapsed: boolean;
  } | null>(null);
  const { user, isLoading } = useAuth();

  const isPos = pathname.startsWith("/pos");
  const desktopCollapsed =
    overrideByRoute && overrideByRoute.path === pathname
      ? overrideByRoute.collapsed
      : isPos;

  const toggleDesktopSidebar = () =>
    setOverrideByRoute({ path: pathname, collapsed: !desktopCollapsed });

  // Prevent mouse-wheel scroll from changing focused <input type="number"> values anywhere
  useEffect(() => {
    const handleWheel = () => {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && active.type === "number") {
        active.blur();
      }
    };
    window.addEventListener("wheel", handleWheel, { passive: true });
    return () => window.removeEventListener("wheel", handleWheel);
  }, []);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-pulse">
            <BrandLogo variant="mark" size="lg" />
          </div>
          <p className="text-xs font-semibold text-muted-foreground">
            {isLoading ? "Verifying encrypted session..." : "Redirecting to sign in..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-background text-foreground transition-colors duration-300">
      <AppSidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        desktopCollapsed={desktopCollapsed}
      />
      <main className="flex-1 min-w-0 flex flex-col">
        <AppTopbar
          onOpenMobileNav={() => setMobileOpen(true)}
          desktopCollapsed={desktopCollapsed}
          onToggleDesktopNav={toggleDesktopSidebar}
        />
        <div className="p-3.5 md:p-4.5 lg:p-5 space-y-4 lg:space-y-5 flex-1">{children}</div>
      </main>
    </div>
  );
}
