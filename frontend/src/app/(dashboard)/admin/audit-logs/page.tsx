"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, FileSearch, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { AuditLogDetailModal } from "@/features/admin/AuditLogDetailModal";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime } from "@/lib/utils";
import { auditService } from "@/services";
import type { AuditLogRecord } from "@/types/api";

const SEVERITY_OPTIONS = [
  { value: "INFO", label: "INFO", sublabel: "Standard operations" },
  { value: "WARN", label: "WARN", sublabel: "Failed logins & lockouts" },
  { value: "CRITICAL", label: "CRITICAL", sublabel: "Token reuse & security events" },
];

export default function AuditLogsPage() {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [severity, setSeverity] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [inspectLog, setInspectLog] = useState<AuditLogRecord | null>(null);

  const canReadAudit = hasPermission("audit:read");

  const auditQuery = useQuery({
    queryKey: ["audit-logs", { page, severity, actionFilter, fromDate, toDate }],
    queryFn: () =>
      auditService.list({
        page,
        limit: 20,
        severity: severity || undefined,
        action: actionFilter.trim() || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
    enabled: canReadAudit,
  });

  if (!canReadAudit) {
    return (
      <Card className="p-8 text-center">
        <ShieldAlert className="size-8 text-destructive mx-auto mb-2" />
        <h2 className="text-sm font-bold">Owner Access Only</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Security audit logs require the <code>audit:read</code> permission.
        </p>
      </Card>
    );
  }

  const columns: DataTableColumn<AuditLogRecord>[] = [
    {
      key: "time",
      header: "Time",
      render: (log) => (
        <span className="whitespace-nowrap text-muted-foreground font-medium">
          {formatDateTime(log.createdAt)}
        </span>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      render: (log) => (
        <Badge
          variant={
            log.severity === "CRITICAL"
              ? "destructive"
              : log.severity === "WARN"
                ? "warning"
                : "info"
          }
        >
          {log.severity}
        </Badge>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (log) => (
        <div>
          <div className="font-bold text-foreground">{log.action}</div>
          <div className="text-[10px] text-muted-foreground">
            {log.entityType}
            {log.entityId ? ` · ${log.entityId.slice(0, 8)}...` : ""}
          </div>
        </div>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (log) => (
        <div>
          <div className="font-semibold text-foreground">{log.actorName ?? "System / Anonymous"}</div>
          {log.actorEmail && <div className="text-[10px] text-muted-foreground">{log.actorEmail}</div>}
        </div>
      ),
    },
    {
      key: "ip",
      header: "IP Address",
      render: (log) => (
        <span className="font-mono text-[11px] text-muted-foreground">{log.ipAddress ?? "—"}</span>
      ),
    },
    {
      key: "details",
      header: "Details",
      align: "right",
      render: (log) => (
        <Button variant="outline" size="xs" onClick={() => setInspectLog(log)}>
          <Eye className="size-3" /> Inspect
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={FileSearch}
        title="Immutable Security & Activity Audit Logs"
        subtitle="Every login, failed attempt, token reuse detection, and RBAC change is permanently recorded."
      />

      <DataTable
        ariaLabel="Security audit logs table"
        columns={columns}
        rows={auditQuery.data?.data ?? []}
        rowKey={(log) => log.id}
        isLoading={auditQuery.isLoading}
        emptyMessage="No audit log entries match the selected filters."
        searchValue={actionFilter}
        onSearchChange={(val) => {
          setActionFilter(val);
          setPage(1);
        }}
        searchPlaceholder="Filter exact action (e.g. AUTH_LOGIN_SUCCESS)"
        filters={
          <>
            <SearchableSelect
              className="w-40"
              options={SEVERITY_OPTIONS}
              value={severity}
              onChange={(val) => {
                setSeverity(val);
                setPage(1);
              }}
              placeholder="Severity..."
              ariaLabel="Filter by severity"
            />
            <DatePicker
              className="w-40"
              value={fromDate}
              onChange={(val) => {
                setFromDate(val);
                setPage(1);
              }}
              placeholder="From date..."
              ariaLabel="Filter from date"
            />
            <DatePicker
              className="w-40"
              value={toDate}
              onChange={(val) => {
                setToDate(val);
                setPage(1);
              }}
              minDate={fromDate || undefined}
              placeholder="To date..."
              ariaLabel="Filter to date"
            />
          </>
        }
        pagination={auditQuery.data?.meta}
        onPageChange={setPage}
      />

      <AuditLogDetailModal log={inspectLog} onClose={() => setInspectLog(null)} />
    </div>
  );
}
