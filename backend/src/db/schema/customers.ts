import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  numeric,
  boolean,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 140 }).notNull(),
    phone: varchar("phone", { length: 30 }).unique(),
    customerType: varchar("customer_type", { length: 20 }).notNull().default("RETAIL"), // RETAIL | WHOLESALE | BOTH
    address: text("address"),
    creditLimit: numeric("credit_limit", { precision: 14, scale: 2 }),
    openingDue: numeric("opening_due", { precision: 14, scale: 2 }).notNull().default("0.00"),
    currentDue: numeric("current_due", { precision: 14, scale: 2 }).notNull().default("0.00"),
    isWalkIn: boolean("is_walk_in").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_customers_name").on(table.name),
    index("idx_customers_type").on(table.customerType),
    check(
      "chk_customers_type",
      sql`${table.customerType} IN ('RETAIL', 'WHOLESALE', 'BOTH')`,
    ),
    check(
      "chk_customers_credit_limit_nonneg",
      sql`${table.creditLimit} IS NULL OR ${table.creditLimit} >= 0`,
    ),
    check("chk_customers_opening_due_nonneg", sql`${table.openingDue} >= 0`),
    check("chk_customers_current_due_nonneg", sql`${table.currentDue} >= 0`),
  ],
);
