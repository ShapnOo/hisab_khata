import React from "react";
import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";

export function UpcomingSliceCard({
  slice,
  title,
  description,
}: {
  slice: string;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-8 max-w-xl shadow-2xs space-y-3">
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
        <Layers className="size-3" /> {slice}
      </div>
      <h2 className="text-base font-extrabold text-foreground">{title}</h2>
      <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
      <div className="pt-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90"
        >
          <ArrowLeft className="size-3.5" /> Back to Overview
        </Link>
      </div>
    </div>
  );
}
