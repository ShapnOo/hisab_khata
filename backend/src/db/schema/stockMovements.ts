import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  numeric,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { products } from "./products.js";
import { users } from "./users.js";

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    movementType: varchar("movement_type", { length: 32 }).notNull(), // PURCHASE_IN | SALE_OUT | SALE_VOID_IN | PURCHASE_VOID_OUT | ADJUSTMENT
    qtyDelta: numeric("qty_delta", { precision: 14, scale: 3 }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 14, scale: 3 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 14, scale: 2 }).notNull().default("0.00"),
    referenceType: varchar("reference_type", { length: 40 }).notNull(), // PURCHASE | SALE | MANUAL_ADJUSTMENT
    referenceId: uuid("reference_id"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_stock_movements_product_id").on(table.productId),
    index("idx_stock_movements_product_created").on(table.productId, table.createdAt),
    index("idx_stock_movements_reference").on(table.referenceType, table.referenceId),
    index("idx_stock_movements_created_at").on(table.createdAt),
    check(
      "chk_stock_movements_type",
      sql`${table.movementType} IN ('PURCHASE_IN', 'SALE_OUT', 'SALE_VOID_IN', 'PURCHASE_VOID_OUT', 'PURCHASE_RETURN_OUT', 'ADJUSTMENT')`,
    ),
    check("chk_stock_movements_qty_nonzero", sql`${table.qtyDelta} <> 0`),
    check("chk_stock_movements_balance_nonneg", sql`${table.balanceAfter} >= 0`),
    check("chk_stock_movements_cost_nonneg", sql`${table.unitCost} >= 0`),
  ],
);
