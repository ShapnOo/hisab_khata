"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getLocalTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parsePlainDate(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatReadableDate(iso: string): string {
  const parsed = parsePlainDate(iso);
  if (!parsed) return iso;
  const monthShort = MONTH_NAMES[parsed.month - 1]?.slice(0, 3) ?? "";
  return `${pad2(parsed.day)} ${monthShort} ${parsed.year}`;
}

export interface DatePickerProps {
  value: string; // Location-agnostic YYYY-MM-DD
  onChange: (isoDate: string) => void;
  placeholder?: string;
  minDate?: string;
  maxDate?: string;
  clearable?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Select date...",
  minDate,
  maxDate,
  clearable = true,
  disabled = false,
  ariaLabel,
  className,
}: DatePickerProps) {
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const initialRefDate = useMemo(
    () => parsePlainDate(value) ?? parsePlainDate(todayIso)!,
    [value, todayIso],
  );

  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [viewYear, setViewYear] = useState(initialRefDate.year);
  const [viewMonth, setViewMonth] = useState(initialRefDate.month); // 1-12

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEscape);
    };
  }, []);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setOpenUpward(window.innerHeight - rect.bottom < 320 && rect.top > 320);
      const refDate = parsePlainDate(value) ?? parsePlainDate(todayIso)!;
      setViewYear(refDate.year);
      setViewMonth(refDate.month);
    }
    setOpen((prev) => !prev);
  };

  const daysGrid = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();

    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: `${viewYear}-${pad2(viewMonth)}-${pad2(d)}`,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    setViewYear(nextYear);
    setViewMonth(nextMonth);
  };

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          onClick={toggleOpen}
          aria-label={ariaLabel ?? placeholder}
          className={cn(
            "w-full h-9.5 px-3 rounded-lg border border-input bg-background text-left text-xs font-medium flex items-center justify-between gap-2 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:opacity-55 transition",
            clearable && value && !disabled && "pr-9",
            open && "border-primary ring-3 ring-primary/15",
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CalendarIcon className="size-3.5 text-muted-foreground shrink-0" />
            <span className={cn("truncate", !value && "text-muted-foreground")}>
              {value ? formatReadableDate(value) : placeholder}
            </span>
          </div>
        </button>

        {clearable && value && !disabled && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={() => onChange("")}
            className="absolute right-2 size-5 rounded grid place-items-center text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
          >
            <X className="size-3" />
          </button>
        )}
      </div>

      {open && (
        <div
          className={cn(
            "absolute left-0 z-50 w-68 rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl p-3 space-y-2.5",
            openUpward ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]",
          )}
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Previous month"
              className="size-7 rounded-lg grid place-items-center hover:bg-muted text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-xs font-extrabold text-foreground">
              {MONTH_NAMES[viewMonth - 1]} {viewYear}
            </span>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Next month"
              className="size-7 rounded-lg grid place-items-center hover:bg-muted text-muted-foreground hover:text-foreground"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-muted-foreground">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-xs">
            {daysGrid.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} />;
              }
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              const outOfRange =
                (minDate && cell.iso < minDate) || (maxDate && cell.iso > maxDate);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={Boolean(outOfRange)}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  className={cn(
                    "h-8 rounded-lg font-semibold transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground font-bold shadow-xs"
                      : isToday
                        ? "border border-primary/50 text-primary hover:bg-primary/10"
                        : "hover:bg-muted text-foreground",
                    outOfRange && "opacity-30 pointer-events-none",
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="px-2 py-1 rounded-md font-bold text-primary hover:bg-primary/10"
            >
              Today
            </button>
            {clearable && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="px-2 py-1 rounded-md font-semibold text-muted-foreground hover:bg-muted"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
