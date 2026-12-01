import { sql } from "drizzle-orm";
import { pgTable, uuid, varchar, text, jsonb, inet, timestamp, index, check } from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entity_type", { length: 60 }).notNull(),
    entityId: varchar("entity_id", { length: 100 }),
    severity: varchar("severity", { length: 20 }).notNull().default("INFO"), // INFO | WARN | CRITICAL
    beforeState: jsonb("before_state"),
    afterState: jsonb("after_state"),
    metadata: jsonb("metadata"),
    ipAddress: inet("ip_address"),
    userAgent: text("user_agent"),
    requestId: varchar("request_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_audit_logs_actor_id").on(table.actorId),
    index("idx_audit_logs_action").on(table.action),
    index("idx_audit_logs_entity").on(table.entityType, table.entityId),
    index("idx_audit_logs_created_at").on(table.createdAt),
    check("chk_audit_logs_severity", sql`${table.severity} IN ('INFO', 'WARN', 'CRITICAL')`),
  ],
);
