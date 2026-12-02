import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  numeric,
  date,
  timestamp,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { purchases } from "./purchases.js";
import { suppliers } from "./suppliers.js";
import { users } from "./users.js";

export const billSubmissions = pgTable(
  "bill_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    submissionNo: varchar("submission_no", { length: 40 }).notNull().unique(),
    submissionDate: date("submission_date").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    totalPurchaseCost: numeric("total_purchase_cost", { precision: 14, scale: 2 }).notNull(),
    totalOtherCost: numeric("total_other_cost", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    totalLandedCost: numeric("total_landed_cost", { precision: 14, scale: 2 }).notNull(),
    expectedSingleSaleValue: numeric("expected_single_sale_value", {
      precision: 14,
      scale: 2,
    }).notNull(),
    expectedBulkSaleValue: numeric("expected_bulk_sale_value", {
      precision: 14,
      scale: 2,
    }).notNull(),
    estimatedProfit: numeric("estimated_profit", { precision: 14, scale: 2 }).notNull(),
    notes: text("notes"),
    status: varchar("status", { length: 24 }).notNull().default("SUBMITTED"),
    voidReason: text("void_reason"),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_bill_submissions_date").on(table.submissionDate),
    index("idx_bill_submissions_supplier_id").on(table.supplierId),
    index("idx_bill_submissions_status").on(table.status),
    check(
      "chk_bill_submissions_status",
      sql`${table.status} IN ('SUBMITTED', 'APPROVED', 'PAID', 'VOIDED')`,
    ),
  ],
);

export const billSubmissionPurchases = pgTable(
  "bill_submission_purchases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    billSubmissionId: uuid("bill_submission_id")
      .notNull()
      .references(() => billSubmissions.id, { onDelete: "cascade" }),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "restrict" }),
  },
  (table) => [
    uniqueIndex("uq_bill_submission_purchase").on(table.billSubmissionId, table.purchaseId),
    index("idx_bsp_purchase_id").on(table.purchaseId),
  ],
);
