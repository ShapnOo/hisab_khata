import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import type { Request } from "express";
import { db } from "../../config/database.js";
import { auditLogs, users } from "../../db/schema/index.js";
import { buildPaginationMeta } from "../../common/utils/pagination.js";
import type { AuditLogsQuery } from "./audit.schema.js";

export interface RecordAuditInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  severity?: "INFO" | "WARN" | "CRITICAL";
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  req?: Request;
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function recordAuditLog(
  input: RecordAuditInput,
  executor: typeof db | DbTx = db,
): Promise<void> {
  const ipAddress = input.req?.ip || input.req?.socket?.remoteAddress || null;
  const userAgent = input.req?.headers["user-agent"] ?? null;
  const requestId = input.req?.requestId ?? null;

  await executor.insert(auditLogs).values({
    actorId: input.actorId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    severity: input.severity ?? "INFO",
    beforeState: input.beforeState ?? null,
    afterState: input.afterState ?? null,
    metadata: input.metadata ?? null,
    ipAddress,
    userAgent,
    requestId,
  });
}

export async function listAuditLogs(query: AuditLogsQuery) {
  const conditions = [];

  if (query.actorId) {
    conditions.push(eq(auditLogs.actorId, query.actorId));
  }
  if (query.action) {
    conditions.push(eq(auditLogs.action, query.action));
  }
  if (query.entityType) {
    conditions.push(eq(auditLogs.entityType, query.entityType));
  }
  if (query.severity) {
    conditions.push(eq(auditLogs.severity, query.severity));
  }
  if (query.from) {
    conditions.push(gte(auditLogs.createdAt, new Date(query.from)));
  }
  if (query.to) {
    conditions.push(lte(auditLogs.createdAt, new Date(query.to)));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: auditLogs.id,
        actorId: auditLogs.actorId,
        actorName: users.name,
        actorEmail: users.email,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        severity: auditLogs.severity,
        beforeState: auditLogs.beforeState,
        afterState: auditLogs.afterState,
        metadata: auditLogs.metadata,
        ipAddress: auditLogs.ipAddress,
        requestId: auditLogs.requestId,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .where(whereClause)
      .orderBy(desc(auditLogs.createdAt))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(whereClause),
  ]);

  const total = countRows[0]?.count ?? 0;
  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}
