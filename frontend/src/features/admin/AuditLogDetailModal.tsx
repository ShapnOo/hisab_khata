"use client";

import React from "react";
import { NativeModal } from "@/components/shared/NativeModal";
import { formatDateTime } from "@/lib/utils";
import type { AuditLogRecord } from "@/types/api";

export function AuditLogDetailModal({
  log,
  onClose,
}: {
  log: AuditLogRecord | null;
  onClose: () => void;
}) {
  return (
    <NativeModal
      open={Boolean(log)}
      onClose={onClose}
      title={`Audit Entry: ${log?.action ?? ""}`}
      subtitle={`Request ID: ${log?.requestId ?? "N/A"}`}
      maxWidthClass="max-w-4xl"
    >
      {log && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-muted/40 border border-border/60">
            <div>
              <span className="text-muted-foreground block text-[10px]">Timestamp</span>
              <span className="font-bold">{formatDateTime(log.createdAt)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[10px]">IP Address</span>
              <span className="font-mono font-bold">{log.ipAddress ?? "—"}</span>
            </div>
          </div>

          {log.beforeState && (
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Before State
              </div>
              <pre className="p-3 rounded-xl bg-muted/50 border border-border overflow-x-auto text-[11px] font-mono">
                {JSON.stringify(log.beforeState, null, 2)}
              </pre>
            </div>
          )}

          {log.afterState && (
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                After State
              </div>
              <pre className="p-3 rounded-xl bg-muted/50 border border-border overflow-x-auto text-[11px] font-mono">
                {JSON.stringify(log.afterState, null, 2)}
              </pre>
            </div>
          )}

          {log.metadata && (
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Metadata
              </div>
              <pre className="p-3 rounded-xl bg-muted/50 border border-border overflow-x-auto text-[11px] font-mono">
                {JSON.stringify(log.metadata, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </NativeModal>
  );
}
