"use client";

import React, { useState } from "react";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppTopbar } from "@/components/layout/AppTopbar";
import { useAuth } from "@/hooks/useAuth";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isLoading } = useAuth();

  if (isLoading && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="size-10 rounded-xl bg-primary/15 border border-primary/30 animate-pulse flex items-center justify-center font-black text-primary">
            HK
          </div>
          <p className="text-xs font-semibold text-muted-foreground">
            Verifying encrypted session...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-background text-foreground transition-colors duration-300">
      <AppSidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <main className="flex-1 min-w-0 flex flex-col">
        <AppTopbar onOpenMobileNav={() => setMobileOpen(true)} />
        <div className="p-3.5 md:p-4.5 lg:p-5 space-y-4 lg:space-y-5 flex-1">{children}</div>
      </main>
    </div>
  );
}
