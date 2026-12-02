"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface NativeModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function NativeModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-2xl",
  children,
}: NativeModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const rect = dialog.getBoundingClientRect();
        const outside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (outside) {
          onClose();
        }
      }}
      className={`m-auto w-[calc(100%-1.5rem)] sm:w-[calc(100%-3rem)] ${maxWidthClass} rounded-2xl border border-border/80 bg-card text-card-foreground p-0 shadow-2xl backdrop:bg-slate-950/55 backdrop:backdrop-blur-xs`}
    >
      <div className="no-print flex items-start justify-between gap-4 px-5 py-4 sm:px-7 sm:py-5 border-b border-border/70">
        <div>
          <h2 id={titleId} className="text-sm sm:text-base font-extrabold tracking-tight text-foreground">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-muted-foreground font-medium mt-0.5">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="size-8 rounded-lg grid place-items-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="native-modal-body p-5 sm:p-7 max-h-[84vh] overflow-y-auto print:p-0 print:max-h-none print:overflow-visible">{children}</div>
    </dialog>
  );
}
