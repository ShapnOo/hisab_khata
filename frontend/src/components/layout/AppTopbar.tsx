"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CornerDownLeft,
  KeyRound,
  Loader2,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  Sun,
  User,
} from "lucide-react";
import { useAuth, useTheme } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { reportsService } from "@/services";
import { getSearchableMenus } from "./navigation";

interface AppTopbarProps {
  onOpenMobileNav: () => void;
  desktopCollapsed?: boolean;
  onToggleDesktopNav?: () => void;
}

const emptySubscribe = () => () => {};

function getGreetingSnapshot(): string {
  const hours = new Date().getHours();
  if (hours < 12) return "Good morning";
  if (hours < 17) return "Good afternoon";
  return "Good evening";
}

export function AppTopbar({
  onOpenMobileNav,
  desktopCollapsed = false,
  onToggleDesktopNav,
}: AppTopbarProps) {
  const router = useRouter();
  const { user, hasPermission, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const greeting = useSyncExternalStore(emptySubscribe, getGreetingSnapshot, () => "Welcome");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const allMenus = useMemo(
    () =>
      getSearchableMenus().filter(
        (item) => !item.permission || hasPermission(item.permission),
      ),
    [hasPermission],
  );

  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allMenus.slice(0, 7);
    return allMenus.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.parent.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)),
    );
  }, [allMenus, searchQuery]);

  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 220);

  const deepSearchQuery = useQuery({
    queryKey: ["global-deep-search", debouncedSearch],
    queryFn: () => reportsService.globalSearch(debouncedSearch, 4),
    enabled: isSearchOpen && debouncedSearch.length >= 2,
    staleTime: 15_000,
  });

  const deepResults = useMemo(
    () => (debouncedSearch.length >= 2 ? deepSearchQuery.data ?? [] : []),
    [debouncedSearch.length, deepSearchQuery.data],
  );

  const combinedResults = useMemo(
    () => [
      ...filteredMenus.map((m) => ({
        key: `menu:${m.href}:${m.label}`,
        title: m.label,
        subtitle: m.description ?? m.href,
        badge: m.parent,
        href: m.href,
        kind: "menu" as const,
      })),
      ...deepResults.map((d) => ({
        key: `deep:${d.category}:${d.id}`,
        title: d.title,
        subtitle: d.subtitle,
        badge: d.badge ? `${d.category} · ${d.badge}` : d.category,
        href: d.href,
        kind: "deep" as const,
      })),
    ],
    [filteredMenus, deepResults],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
      } else if (e.key === "Escape") {
        setIsSearchOpen(false);
        setIsProfileOpen(false);
        setIsNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isSearchOpen || combinedResults.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % combinedResults.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + combinedResults.length) % combinedResults.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = combinedResults[focusedIndex];
      if (target) {
        setIsSearchOpen(false);
        setSearchQuery("");
        router.push(target.href);
      }
    }
  };

  const initials = useMemo(() => {
    const name = user?.name ?? "User";
    return name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }, [user?.name]);

  return (
    <header className="h-14 px-4 lg:px-5 flex items-center gap-3 border-b border-border/60 bg-card/90 backdrop-blur-md sticky top-0 z-20 transition-colors duration-300 shadow-2xs">
      <button
        type="button"
        onClick={onOpenMobileNav}
        aria-label="Open navigation menu"
        className="lg:hidden size-9 grid place-items-center rounded-lg hover:bg-muted text-foreground"
      >
        <Menu className="size-4.5" />
      </button>

      {onToggleDesktopNav && (
        <button
          type="button"
          onClick={onToggleDesktopNav}
          aria-label={desktopCollapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"}
          title={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden lg:grid size-9 place-items-center rounded-lg border border-border/60 hover:bg-muted text-foreground"
        >
          {desktopCollapsed ? (
            <PanelLeftOpen className="size-4" />
          ) : (
            <PanelLeftClose className="size-4" />
          )}
        </button>
      )}

      <div className="min-w-0">
        <h1 className="text-sm font-bold tracking-tight text-foreground truncate">
          {greeting}, {user?.name ?? "User"}
        </h1>
        <p className="text-[11px] text-muted-foreground/90 font-medium truncate">
          Hisab Khata · Inventory, Billing &amp; Baki Ledger
        </p>
      </div>

      <div className="ml-auto flex items-center gap-2.5">
        {/* Global ⌘K Search matching CriptonHRIS */}
        <div className="relative hidden md:block" ref={searchContainerRef}>
          <div className="relative group">
            <Search className="size-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input
              ref={searchInputRef}
              value={searchQuery}
              onFocus={() => setIsSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setFocusedIndex(0);
                setIsSearchOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search pages, products, customers, INV/RCP/EXP..."
              aria-label="Global menu and record search"
              className="w-72 focus:w-88 pl-10 pr-14 h-9.5 rounded-full bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 focus:border-primary/80 focus:bg-card focus:ring-4 focus:ring-primary/10 outline-none text-xs transition-all duration-300 font-bold"
            />
            <kbd className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[9px] font-black px-2 py-0.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 shadow-2xs select-none pointer-events-none">
              ⌘K
            </kbd>
          </div>

          {isSearchOpen && (
            <div className="absolute right-0 top-11.5 w-[420px] bg-card/95 backdrop-blur-xl border border-border rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.14)] overflow-hidden z-50">
              <div className="px-4 py-2.5 bg-muted/40 border-b border-border/60 flex items-center justify-between text-[10px] font-black text-muted-foreground uppercase tracking-widest">
                <span className="flex items-center gap-1.5">
                  {deepSearchQuery.isFetching && <Loader2 className="size-3 animate-spin" />}
                  {searchQuery
                    ? `Search Results (${combinedResults.length})`
                    : "Quick Access Menus"}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-muted text-[8.5px] font-bold lowercase tracking-normal">
                  esc to close
                </span>
              </div>

              <div className="max-h-80 overflow-y-auto p-2 space-y-1">
                {combinedResults.map((item, idx) => {
                  const isFocused = idx === focusedIndex;
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={() => {
                        setIsSearchOpen(false);
                        setSearchQuery("");
                      }}
                      className={`w-full group text-left flex items-center gap-3 p-2.5 rounded-xl transition duration-150 border ${
                        isFocused
                          ? "bg-primary/[0.08] border-primary/25 text-primary"
                          : "hover:bg-muted/50 border-transparent text-foreground"
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-black tracking-tight leading-none truncate">
                            {item.title}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${
                              item.kind === "deep"
                                ? "bg-primary/10 text-primary"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {item.badge}
                          </span>
                        </div>
                        {item.subtitle && (
                          <div className="text-[9.5px] text-muted-foreground mt-1 font-medium leading-tight truncate">
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                      {isFocused && (
                        <div className="flex items-center gap-1 text-[8px] font-black px-2 py-1 rounded-md bg-primary text-primary-foreground shadow-xs shrink-0">
                          <span>Enter</span>
                          <CornerDownLeft className="size-2.5" />
                        </div>
                      )}
                    </Link>
                  );
                })}

                {combinedResults.length === 0 && !deepSearchQuery.isFetching && (
                  <div className="px-4 py-6 text-center text-muted-foreground font-semibold text-xs">
                    No matching menus or records found.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Light / Dark Mode Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Light/Dark Theme"
          title="Toggle Light/Dark Theme"
          className="relative size-9 grid place-items-center rounded-lg hover:bg-muted text-foreground/80 hover:text-foreground transition-colors duration-200"
        >
          {theme === "dark" ? (
            <Sun className="size-4.5 text-amber-400 transition-transform duration-300 hover:rotate-45" />
          ) : (
            <Moon className="size-4.5 text-primary transition-transform duration-300 hover:-rotate-12" />
          )}
        </button>

        {/* Security & Operational Notifications Bell */}
        <div className="relative flex items-center mr-1" ref={notifRef}>
          <button
            type="button"
            onClick={() => setIsNotifOpen((v) => !v)}
            aria-label="Notifications"
            aria-expanded={isNotifOpen}
            aria-haspopup="menu"
            className="relative size-9 grid place-items-center rounded-lg hover:bg-muted text-foreground/80 hover:text-foreground transition-colors duration-200"
          >
            <Bell className="size-4.5" />
            <span className="absolute top-1 left-1.5 px-1 py-0.2 text-[8px] font-extrabold bg-primary text-primary-foreground rounded shadow-2xs min-w-[12px] text-center">
              0
            </span>
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 top-[calc(100%+8px)] w-80 z-50 rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between bg-muted/40">
                <span className="text-xs font-extrabold">System &amp; Stock Alerts</span>
                <span className="text-[10px] font-semibold text-muted-foreground">Live</span>
              </div>
              <div className="py-8 px-4 text-center text-xs text-muted-foreground font-medium">
                No unread operational alerts.
              </div>
            </div>
          )}
        </div>

        {/* Profile Block matching CriptonHRIS */}
        <div className="relative pl-3.5 border-l border-border/60">
          <button
            type="button"
            onClick={() => setIsProfileOpen((v) => !v)}
            aria-expanded={isProfileOpen}
            aria-haspopup="menu"
            className="flex items-center gap-3 hover:opacity-85 transition-opacity text-left focus:outline-none"
          >
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-foreground">{user?.name ?? "Loading..."}</div>
              <div className="text-[9px] font-bold text-muted-foreground/85 mt-0.5 uppercase tracking-wider">
                {user?.roleCode ?? "USER"} · Token Session
              </div>
            </div>
            <div className="size-9 rounded-full overflow-hidden border border-border/80 shadow-2xs shrink-0 bg-primary/10 text-primary flex items-center justify-center text-xs font-extrabold">
              {initials}
            </div>
          </button>

          {isProfileOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsProfileOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-popover text-popover-foreground z-50 p-1.5 shadow-xl">
                <div className="px-3 py-2 border-b border-border/60 mb-1">
                  <p className="text-xs font-extrabold truncate">{user?.name}</p>
                  <p className="text-[10px] text-muted-foreground font-medium truncate">
                    {user?.email}
                  </p>
                  <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-bold">
                    <Shield className="size-2.5" />
                    {user?.roleCode}
                  </span>
                </div>

                <Link
                  href="/profile"
                  onClick={() => setIsProfileOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold hover:bg-muted transition-colors text-left"
                >
                  <User className="size-4 text-primary" />
                  <span>My Profile</span>
                </Link>

                <Link
                  href="/profile#change-password"
                  onClick={() => setIsProfileOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold hover:bg-muted transition-colors text-left"
                >
                  <KeyRound className="size-4 text-primary" />
                  <span>Change Password</span>
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    void logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors text-left"
                >
                  <LogOut className="size-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
