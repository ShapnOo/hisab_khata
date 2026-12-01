"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface FieldWrapperProps {
  label?: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function FieldWrapper({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: FieldWrapperProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={htmlFor} className="block text-xs font-bold text-foreground">
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </label>
      )}
      {hint && <span className="block text-[10px] text-muted-foreground">{hint}</span>}
      {children}
      {error && <p className="text-[11px] font-semibold text-destructive">{error}</p>}
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, leftIcon, rightSlot, ...props }, ref) => {
    return (
      <div className="relative">
        {leftIcon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          className={cn(
            "w-full h-9.5 rounded-lg border border-input bg-background text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:opacity-55 transition",
            leftIcon ? "pl-9.5" : "px-3",
            rightSlot ? "pr-10" : "pr-3",
            className,
          )}
          {...props}
        />
        {rightSlot && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
            {rightSlot}
          </div>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "w-full h-9.5 px-3 rounded-lg border border-input bg-background text-xs font-semibold text-foreground outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:opacity-55 transition",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "w-full min-h-20 p-3 rounded-lg border border-input bg-background text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:opacity-55 transition",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
