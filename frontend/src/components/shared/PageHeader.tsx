import React from "react";
import type { LucideIcon } from "lucide-react";

export interface PageHeaderProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ icon: Icon, title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border/70 rounded-2xl p-4 shadow-2xs">
      <div className="flex items-center gap-3 min-w-0">
        <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Icon className="size-4.5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold tracking-tight text-foreground truncate">{title}</h2>
          {subtitle && (
            <p className="text-[11px] text-muted-foreground font-medium truncate">{subtitle}</p>
          )}
        </div>
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
