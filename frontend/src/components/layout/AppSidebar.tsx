"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  File,
  FileCode2,
  LogOut,
  UserCog,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { SIDEBAR_NAV } from "./navigation";

const SCROLL_STORAGE_KEY = "hk_sidebar_scroll";
const MENU_STORAGE_KEY = "hk_sidebar_menus";

interface AppSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function AppSidebar({ mobileOpen, onCloseMobile }: AppSidebarProps) {
  const pathname = usePathname();
  const { hasPermission, logout } = useAuth();
  const scrollRef = useRef<HTMLElement>(null);

  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const item of SIDEBAR_NAV) {
      if (item.subitems?.some((sub) => pathname === sub.href || pathname.startsWith(`${sub.href}/`))) {
        initial[item.label] = true;
      }
    }
    if (typeof window !== "undefined") {
      try {
        const saved = sessionStorage.getItem(MENU_STORAGE_KEY);
        if (saved) {
          return { ...(JSON.parse(saved) as Record<string, boolean>), ...initial };
        }
      } catch {
        // Ignore storage read failure
      }
    }
    return {
      "Security & Access": true,
      "Inventory & Stock-In": true,
      ...initial,
    };
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(openMenus));
    } catch {
      // Ignore storage error
    }
  }, [openMenus]);

  useEffect(() => {
    if (typeof window === "undefined" || !scrollRef.current) return;
    const savedScroll = sessionStorage.getItem(SCROLL_STORAGE_KEY);
    if (savedScroll) {
      scrollRef.current.scrollTop = parseInt(savedScroll, 10) || 0;
    }
  }, []);

  const toggleMenu = (label: string) => {
    setOpenMenus((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const visibleNav = SIDEBAR_NAV.filter((item) => {
    if (item.permission && !hasPermission(item.permission)) return false;
    if (item.subitems) {
      return item.subitems.some((sub) => !sub.permission || hasPermission(sub.permission));
    }
    return true;
  });

  const swaggerUrl = process.env.NEXT_PUBLIC_API_DOCS_URL || "http://localhost:4000/api-docs";

  const sidebarContent = (
    <aside className="flex w-72 h-full flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border select-none">
      {/* Brand Header matching CriptonHRIS */}
      <div className="px-5 py-4 flex items-center gap-2.5 border-b border-sidebar-border/80 group relative">
        <Link href="/" onClick={onCloseMobile} className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="relative size-8.5 rounded-xl text-sm tracking-tight [perspective:1000px] shrink-0">
            <div className="relative w-full h-full transition-transform duration-500 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)]">
              <div className="absolute inset-0 bg-gradient-to-br from-primary to-primary-glow font-extrabold text-primary-foreground shadow-[0_4px_12px_oklch(0.48_0.19_255/0.25)] flex items-center justify-center rounded-xl [backface-visibility:hidden]">
                HK
              </div>
              <div className="absolute inset-0 bg-sidebar-primary text-primary-foreground flex items-center justify-center rounded-xl [transform:rotateY(180deg)] [backface-visibility:hidden] shadow-md border-2 border-primary/20 text-[10px] font-black">
                POS
              </div>
            </div>
          </div>

          <div className="leading-tight truncate">
            <div className="font-extrabold tracking-tight text-[13px] text-sidebar-foreground group-hover:text-primary transition-colors duration-300 truncate">
              Hisab Khata
            </div>
            <div className="text-[9px] uppercase tracking-[0.2em] font-bold text-sidebar-primary flex items-center gap-1">
              <span>SINGLE</span>
              <span className="opacity-40">•</span>
              <span className="text-amber-500 font-black">BULK</span>
            </div>
          </div>
        </Link>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden size-7 rounded-lg grid place-items-center text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Navigation List */}
      <nav
        ref={scrollRef}
        onScroll={(e) => {
          try {
            sessionStorage.setItem(SCROLL_STORAGE_KEY, String(e.currentTarget.scrollTop));
          } catch {
            // Ignore
          }
        }}
        className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-none"
      >
        <div className="px-2.5 pb-2 text-[9px] font-extrabold uppercase tracking-widest text-sidebar-foreground/45 flex items-center justify-between">
          <span>Business Operations</span>
        </div>

        {visibleNav.map((item) => {
          const Icon = item.icon;

          if (!item.subitems) {
            const isActive =
              item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <div key={item.label} className="border-b border-sidebar-border/30 last:border-0 pb-1">
                <Link
                  href={item.href ?? "/"}
                  onClick={onCloseMobile}
                  className={[
                    "group flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[12px] font-semibold transition-all duration-200",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-2xs"
                      : "text-sidebar-foreground/85 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground",
                  ].join(" ")}
                >
                  <Icon className="size-3.5 transition-transform duration-300 group-hover:scale-110 group-hover:text-sidebar-primary" />
                  <span className="truncate">{item.label}</span>
                  {item.badge && (
                    <span className="ml-auto text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                      {item.badge}
                    </span>
                  )}
                  {isActive && (
                    <span className="ml-auto size-1.5 rounded-full bg-sidebar-primary shadow-[0_0_8px_var(--sidebar-primary)] animate-pulse" />
                  )}
                </Link>
              </div>
            );
          }

          const allowedSubs = item.subitems.filter(
            (sub) => !sub.permission || hasPermission(sub.permission),
          );
          const isParentActive = allowedSubs.some(
            (sub) => pathname === sub.href || pathname.startsWith(`${sub.href}/`),
          );
          const isOpen = Boolean(openMenus[item.label]);

          return (
            <div key={item.label} className="border-b border-sidebar-border/30 last:border-0 pb-1">
              <button
                type="button"
                onClick={() => toggleMenu(item.label)}
                className={[
                  "w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[12px] font-semibold transition-all duration-200",
                  isParentActive
                    ? "bg-sidebar-accent/50 text-sidebar-foreground font-bold"
                    : "text-sidebar-foreground/85 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground",
                ].join(" ")}
              >
                <Icon
                  className={[
                    "size-3.5 transition-transform duration-300",
                    isParentActive ? "text-primary" : "text-sidebar-foreground/70",
                  ].join(" ")}
                />
                <span className="flex-1 truncate text-left">{item.label}</span>
                {isOpen ? (
                  <ChevronDown className="size-3.5 text-sidebar-foreground/45 transition-transform duration-300" />
                ) : (
                  <ChevronRight className="size-3.5 text-sidebar-foreground/45 transition-transform duration-300" />
                )}
              </button>

              <div
                className={[
                  "overflow-hidden transition-all duration-300 space-y-0.5 pl-3.5 bg-sidebar-accent/25 rounded-xl",
                  isOpen ? "max-h-[600px] opacity-100 py-1.5 mt-0.5" : "max-h-0 opacity-0",
                ].join(" ")}
              >
                {allowedSubs.map((sub) => {
                  const isSubActive =
                    pathname === sub.href || pathname.startsWith(`${sub.href}/`);
                  return (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      onClick={onCloseMobile}
                      className={[
                        "group flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all duration-150",
                        isSubActive
                          ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                          : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      ].join(" ")}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <File
                          className={[
                            "size-3 shrink-0",
                            isSubActive ? "text-primary-foreground" : "text-sidebar-foreground/45",
                          ].join(" ")}
                        />
                        <span className="truncate">{sub.label}</span>
                      </div>
                      {sub.badge && (
                        <span
                          className={[
                            "text-[8px] font-bold px-1.5 py-0.5 rounded leading-none ml-1 shrink-0",
                            isSubActive
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20",
                          ].join(" ")}
                        >
                          {sub.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Sticky Footer matching CriptonHRIS */}
      <div className="p-3 border-t border-sidebar-border/80 flex items-center justify-between gap-1 text-[11px]">
        <Link
          href="/profile"
          onClick={onCloseMobile}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors group"
        >
          <UserCog className="size-3.5 transition-transform duration-300 group-hover:rotate-12" />
          <span>Profile</span>
        </Link>

        <a
          href={swaggerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors group"
          title="Open Swagger OpenAPI Docs"
        >
          <FileCode2 className="size-3.5 transition-transform duration-300 group-hover:scale-110" />
          <span>Swagger</span>
        </a>

        <button
          type="button"
          onClick={() => void logout()}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sidebar-foreground/70 hover:text-rose-600 hover:bg-rose-500/10 transition-colors group"
          title="Sign Out"
        >
          <LogOut className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5 text-rose-500" />
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Sticky Rail */}
      <div className="hidden lg:block h-screen sticky top-0 shrink-0">{sidebarContent}</div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
