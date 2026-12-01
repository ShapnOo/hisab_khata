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

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 140 }).notNull(),
    phone: varchar("phone", { length: 30 }),
    companyName: varchar("company_name", { length: 160 }),
    address: text("address"),
    notes: text("notes"),
    openingPayable: numeric("opening_payable", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    currentPayable: numeric("current_payable", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_suppliers_name").on(table.name),
    index("idx_suppliers_phone").on(table.phone),
    check("chk_suppliers_opening_payable_nonneg", sql`${table.openingPayable} >= 0`),
    check("chk_suppliers_current_payable_nonneg", sql`${table.currentPayable} >= 0`),
  ],
);
