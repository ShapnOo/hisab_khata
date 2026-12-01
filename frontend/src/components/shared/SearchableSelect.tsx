"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  disabled?: boolean;
}

export interface SearchableSelectProps {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  disabled?: boolean;
  quickAddLabel?: string;
  onQuickAdd?: () => void;
  onSearchChange?: (query: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Select an option...",
  searchPlaceholder = "Type to search...",
  emptyText = "No matching options",
  clearable = true,
  disabled = false,
  quickAddLabel,
  onQuickAdd,
  onSearchChange,
  ariaLabel,
  className,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [openUpward, setOpenUpward] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) ||
        (opt.badge && opt.badge.toLowerCase().includes(q)),
    );
  }, [options, query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!onSearchChange || !open) return;
    const timer = setTimeout(() => {
      onSearchChange(query.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [query, open, onSearchChange]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < 280 && rect.top > 280);
      setQuery("");
      setHighlightedIdx(0);
      setOpen(true);
      requestAnimationFrame(() => searchInputRef.current?.focus());
    } else {
      setOpen(false);
    }
  };

  const selectValue = (opt: SearchableOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    setQuery("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!open || filteredOptions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % filteredOptions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev - 1 + filteredOptions.length) % filteredOptions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredOptions[highlightedIdx];
      if (target) selectValue(target);
    }
  };

  return (
    <div ref={containerRef} className={cn("relative", className)} onKeyDown={handleKeyDown}>
      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          onClick={toggleOpen}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-label={ariaLabel ?? placeholder}
          className={cn(
            "w-full h-9.5 px-3 rounded-lg border border-input bg-background text-left text-xs font-medium flex items-center justify-between gap-2 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:opacity-55 transition",
            clearable && selectedOption && !disabled ? "pr-13" : "pr-8",
            open && "border-primary ring-3 ring-primary/15",
          )}
        >
          <span className={cn("truncate", !selectedOption && "text-muted-foreground")}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </button>

        <div className="absolute right-2.5 flex items-center gap-1 pointer-events-none">
          {clearable && selectedOption && !disabled && (
            <button
              type="button"
              aria-label="Clear selection"
              onClick={() => onChange("")}
              className="pointer-events-auto size-5 rounded grid place-items-center text-muted-foreground hover:text-foreground hover:bg-muted"
            >
              <X className="size-3" />
            </button>
          )}
          <ChevronDown
            className={cn(
              "size-3.5 text-muted-foreground transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </div>
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className={cn(
            "absolute left-0 right-0 z-50 rounded-xl border border-border bg-popover text-popover-foreground shadow-xl overflow-hidden",
            openUpward ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]",
          )}
        >
          <div className="p-2 border-b border-border/60 bg-muted/30">
            <div className="relative">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIdx(0);
                }}
                placeholder={searchPlaceholder}
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-input bg-background text-xs outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
            {filteredOptions.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIdx;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onClick={() => selectValue(opt)}
                  className={cn(
                    "w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors",
                    isHighlighted ? "bg-primary/10 text-primary" : "hover:bg-muted/60",
                    isSelected && "font-bold",
                    opt.disabled && "opacity-45 cursor-not-allowed",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{opt.label}</div>
                    {opt.sublabel && (
                      <div className="text-[10px] text-muted-foreground truncate">
                        {opt.sublabel}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {opt.badge && (
                      <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[9.5px] font-bold">
                        {opt.badge}
                      </span>
                    )}
                    {isSelected && <Check className="size-3.5 text-primary" />}
                  </div>
                </button>
              );
            })}

            {filteredOptions.length === 0 && (
              <div className="py-5 text-center text-xs text-muted-foreground font-medium">
                {emptyText}
              </div>
            )}
          </div>

          {onQuickAdd && (
            <div className="p-1.5 border-t border-border/60 bg-muted/20">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onQuickAdd();
                }}
                className="w-full h-8 px-2.5 rounded-lg text-xs font-bold text-primary hover:bg-primary/10 flex items-center gap-1.5 transition-colors"
              >
                <Plus className="size-3.5" />
                <span>{quickAddLabel ?? "Quick Create New"}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
