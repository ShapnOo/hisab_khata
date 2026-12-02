"use client";

import React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export interface BrandLogoProps {
  variant?: "full" | "mark";
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  showTagline?: boolean;
}

export function BrandLogo({
  variant = "full",
  size = "md",
  className,
}: BrandLogoProps) {
  if (variant === "mark") {
    const px = size === "sm" ? 32 : size === "xl" ? 56 : size === "lg" ? 48 : 40;
    return (
      <div
        className={cn(
          "inline-flex items-center justify-center rounded-xl p-1 dark:bg-white/95 dark:shadow-sm shrink-0",
          className,
        )}
      >
        <Image
          src="/logo-mark.png"
          alt="Hisab Khata"
          width={px}
          height={px}
          unoptimized
          priority
          className="object-contain"
        />
      </div>
    );
  }

  const heightClass =
    size === "sm" ? "h-8" : size === "xl" ? "h-16" : size === "lg" ? "h-12" : "h-10";

  return (
    <div className={cn("inline-flex flex-col items-start gap-1", className)}>
      <div className="inline-flex items-center rounded-xl transition-colors dark:bg-white/95 dark:px-2.5 dark:py-1 dark:shadow-sm">
        <Image
          src="/logo.png"
          alt="Hisab Khata Logo"
          width={186}
          height={80}
          unoptimized
          priority
          className={cn("w-auto object-contain", heightClass)}
        />
      </div>
    </div>
  );
}
