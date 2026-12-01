"use client";

import React from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";

export type KpiTint = "primary" | "success" | "warning" | "info" | "violet" | "rose";

export interface KpiStatItem {
  label: string;
  value: string;
  delta: string;
  up: boolean;
  icon: LucideIcon;
  tint: KpiTint;
  subText: string;
  sparkSeed?: number;
}

const tintMap: Record<KpiTint, { card: string; iconBg: string; stroke: string; ring: string }> = {
  primary: {
    card: "bg-[oklch(0.99_0.005_255)] dark:bg-[oklch(0.16_0.015_255)] border-[oklch(0.48_0.19_255/0.12)] hover:border-[oklch(0.48_0.19_255/0.35)]",
    iconBg: "bg-primary text-primary-foreground shadow-[0_3px_10px_oklch(0.48_0.19_255/0.2)]",
    stroke: "var(--primary)",
    ring: "ring-primary/5",
  },
  success: {
    card: "bg-[oklch(0.99_0.005_160)] dark:bg-[oklch(0.16_0.015_165)] border-[oklch(0.62_0.16_155/0.12)] hover:border-[oklch(0.62_0.16_155/0.35)]",
    iconBg: "bg-success text-success-foreground shadow-[0_3px_10px_oklch(0.62_0.16_155/0.25)]",
    stroke: "var(--success)",
    ring: "ring-success/5",
  },
  warning: {
    card: "bg-[oklch(0.99_0.005_75)] dark:bg-[oklch(0.16_0.015_70)] border-[oklch(0.75_0.16_75/0.12)] hover:border-[oklch(0.75_0.16_75/0.35)]",
    iconBg: "bg-warning text-warning-foreground shadow-[0_3px_10px_oklch(0.75_0.16_75/0.2)]",
    stroke: "var(--warning)",
    ring: "ring-warning/5",
  },
  info: {
    card: "bg-[oklch(0.99_0.005_250)] dark:bg-[oklch(0.16_0.015_250)] border-[oklch(0.58_0.16_250/0.12)] hover:border-[oklch(0.58_0.16_250/0.35)]",
    iconBg: "bg-info text-info-foreground shadow-[0_3px_10px_oklch(0.58_0.16_250/0.2)]",
    stroke: "var(--info)",
    ring: "ring-info/5",
  },
  violet: {
    card: "bg-[oklch(0.99_0.005_300)] dark:bg-[oklch(0.16_0.015_300)] border-[oklch(0.6_0.19_300/0.12)] hover:border-[oklch(0.6_0.19_300/0.35)]",
    iconBg: "bg-[oklch(0.6_0.19_300)] text-white shadow-[0_3px_10px_oklch(0.6_0.19_300/0.2)]",
    stroke: "oklch(0.6 0.19 300)",
    ring: "ring-[oklch(0.6_0.19_300)]/5",
  },
  rose: {
    card: "bg-[oklch(0.99_0.005_15)] dark:bg-[oklch(0.16_0.015_15)] border-[oklch(0.6_0.19_15/0.12)] hover:border-[oklch(0.6_0.19_15/0.35)]",
    iconBg: "bg-[oklch(0.6_0.19_15)] text-white shadow-[0_3px_10px_oklch(0.6_0.19_15/0.2)]",
    stroke: "oklch(0.6 0.19 15)",
    ring: "ring-[oklch(0.6_0.19_15)]/5",
  },
};

function makeSparkData(seed: number) {
  return Array.from({ length: 10 }, (_, i) => ({
    v: 20 + Math.sin(i / 1.5 + seed) * 8 + seed * 2 + i * 1.4,
  }));
}

export function KpiStatGrid({ items }: { items: KpiStatItem[] }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
      {items.map((item, idx) => {
        const Icon = item.icon;
        const t = tintMap[item.tint];
        const gradId = `kpi-g-${idx}`;
        const data = makeSparkData(item.sparkSeed ?? idx + 1);

        return (
          <div
            key={item.label}
            className={`group relative overflow-hidden rounded-lg border p-3.5 ring-1 ${t.ring} ${t.card} transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md`}
          >
            <div className="flex items-start justify-between gap-2 relative z-10">
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground/80 truncate">
                  {item.label}
                </div>
                <div className="mt-1 text-xl font-extrabold tracking-tight leading-none text-foreground">
                  {item.value}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  <span
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[8.5px] font-bold bg-background/60 border border-border/30 shadow-2xs ${
                      item.up ? "text-success" : "text-destructive"
                    }`}
                  >
                    {item.up ? (
                      <TrendingUp className="size-2.5" />
                    ) : (
                      <TrendingDown className="size-2.5" />
                    )}
                    {item.delta}
                  </span>
                  <span className="text-[9px] text-muted-foreground/85 font-medium truncate flex-1 leading-tight">
                    {item.subText}
                  </span>
                </div>
              </div>

              <div
                className={`size-8 rounded-lg shrink-0 flex items-center justify-center ${t.iconBg}`}
              >
                <Icon className="size-4" />
              </div>
            </div>

            <div className="h-7 -mx-3.5 -mb-3.5 mt-2 opacity-65">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data}>
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={t.stroke} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={t.stroke} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area
                    type="monotone"
                    dataKey="v"
                    stroke={t.stroke}
                    strokeWidth={1.6}
                    fillOpacity={1}
                    fill={`url(#${gradId})`}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      })}
    </div>
  );
}
