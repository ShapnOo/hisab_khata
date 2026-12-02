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
  check,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    expenseNo: varchar("expense_no", { length: 40 }).notNull().unique(),
    expenseDate: date("expense_date").notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    paymentMethod: varchar("payment_method", { length: 24 }).notNull(),
    referenceNo: varchar("reference_no", { length: 80 }),
    notes: text("notes"),
    status: varchar("status", { length: 20 }).notNull().default("COMPLETED"),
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
    index("idx_expenses_date").on(table.expenseDate),
    index("idx_expenses_category").on(table.category),
    index("idx_expenses_status").on(table.status),
    check("chk_expenses_amount_pos", sql`${table.amount} > 0`),
    check(
      "chk_expenses_method",
      sql`${table.paymentMethod} IN ('CASH', 'BANK', 'BKASH', 'NAGAD', 'CARD', 'OTHER')`,
    ),
    check("chk_expenses_status", sql`${table.status} IN ('COMPLETED', 'VOIDED')`),
  ],
);
