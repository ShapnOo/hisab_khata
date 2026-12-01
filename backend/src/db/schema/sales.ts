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
import { customers } from "./customers.js";
import { products } from "./products.js";
import { users } from "./users.js";

export const sales = pgTable(
  "sales",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceNo: varchar("invoice_no", { length: 40 }).notNull().unique(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    defaultSaleMode: varchar("default_sale_mode", { length: 16 }).notNull(), // SINGLE | BULK
    subtotalAmount: numeric("subtotal_amount", { precision: 14, scale: 2 }).notNull(),
    discountAmount: numeric("discount_amount", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    totalAmount: numeric("total_amount", { precision: 14, scale: 2 }).notNull(),
    paidAmount: numeric("paid_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
    dueAmount: numeric("due_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
    paymentStatus: varchar("payment_status", { length: 20 }).notNull(), // PAID | PARTIAL | DUE
    status: varchar("status", { length: 20 }).notNull().default("COMPLETED"), // COMPLETED | VOIDED
    creditLimitOverridden: boolean("credit_limit_overridden").notNull().default(false),
    notes: text("notes"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_sales_customer_id").on(table.customerId),
    index("idx_sales_created_by").on(table.createdBy),
    index("idx_sales_created_at").on(table.createdAt),
    index("idx_sales_payment_status").on(table.paymentStatus),
    index("idx_sales_status").on(table.status),
    check("chk_sales_mode", sql`${table.defaultSaleMode} IN ('SINGLE', 'BULK')`),
    check("chk_sales_subtotal_nonneg", sql`${table.subtotalAmount} >= 0`),
    check("chk_sales_discount_nonneg", sql`${table.discountAmount} >= 0`),
    check("chk_sales_total_nonneg", sql`${table.totalAmount} >= 0`),
    check("chk_sales_paid_nonneg", sql`${table.paidAmount} >= 0`),
    check("chk_sales_due_nonneg", sql`${table.dueAmount} >= 0`),
    check("chk_sales_balance_eq", sql`${table.paidAmount} + ${table.dueAmount} = ${table.totalAmount}`),
    check("chk_sales_payment_status", sql`${table.paymentStatus} IN ('PAID', 'PARTIAL', 'DUE')`),
    check("chk_sales_status", sql`${table.status} IN ('COMPLETED', 'VOIDED')`),
  ],
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    saleMode: varchar("sale_mode", { length: 16 }).notNull(), // SINGLE | BULK
    qty: numeric("qty", { precision: 14, scale: 3 }).notNull(),
    suggestedPriceSnapshot: numeric("suggested_price_snapshot", {
      precision: 14,
      scale: 2,
    }).notNull(),
    unitPrice: numeric("unit_price", { precision: 14, scale: 2 }).notNull(),
    unitCostSnapshot: numeric("unit_cost_snapshot", { precision: 14, scale: 2 }).notNull(),
    lineTotal: numeric("line_total", { precision: 14, scale: 2 }).notNull(),
    isBelowSuggested: boolean("is_below_suggested").notNull().default(false),
    isBelowCost: boolean("is_below_cost").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_sale_items_sale_id").on(table.saleId),
    index("idx_sale_items_product_id").on(table.productId),
    check("chk_sale_items_mode", sql`${table.saleMode} IN ('SINGLE', 'BULK')`),
    check("chk_sale_items_qty_pos", sql`${table.qty} > 0`),
    check("chk_sale_items_suggested_nonneg", sql`${table.suggestedPriceSnapshot} >= 0`),
    check("chk_sale_items_unit_price_nonneg", sql`${table.unitPrice} >= 0`),
    check("chk_sale_items_cost_nonneg", sql`${table.unitCostSnapshot} >= 0`),
    check("chk_sale_items_total_nonneg", sql`${table.lineTotal} >= 0`),
  ],
);

export const saleReturns = pgTable(
  "sale_returns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    returnNo: varchar("return_no", { length: 40 }).notNull().unique(),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    totalReturnAmount: numeric("total_return_amount", { precision: 14, scale: 2 }).notNull(),
    dueReducedAmount: numeric("due_reduced_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
    cashRefundAmount: numeric("cash_refund_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
    isFullReturn: boolean("is_full_return").notNull().default(false),
    reason: text("reason").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_sale_returns_sale_id").on(table.saleId),
    index("idx_sale_returns_customer_id").on(table.customerId),
    index("idx_sale_returns_created_at").on(table.createdAt),
    check("chk_sale_returns_total_pos", sql`${table.totalReturnAmount} > 0`),
    check("chk_sale_returns_due_nonneg", sql`${table.dueReducedAmount} >= 0`),
    check("chk_sale_returns_refund_nonneg", sql`${table.cashRefundAmount} >= 0`),
  ],
);

export const saleReturnItems = pgTable(
  "sale_return_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    saleReturnId: uuid("sale_return_id")
      .notNull()
      .references(() => saleReturns.id, { onDelete: "cascade" }),
    saleItemId: uuid("sale_item_id").references(() => saleItems.id, { onDelete: "set null" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    returnQty: numeric("return_qty", { precision: 14, scale: 3 }).notNull(),
    unitPriceSnapshot: numeric("unit_price_snapshot", { precision: 14, scale: 2 }).notNull(),
    returnAmount: numeric("return_amount", { precision: 14, scale: 2 }).notNull(),
  },
  (table) => [
    index("idx_sale_return_items_return_id").on(table.saleReturnId),
    index("idx_sale_return_items_product_id").on(table.productId),
    check("chk_sale_return_items_qty_pos", sql`${table.returnQty} > 0`),
    check("chk_sale_return_items_price_nonneg", sql`${table.unitPriceSnapshot} >= 0`),
    check("chk_sale_return_items_amount_nonneg", sql`${table.returnAmount} >= 0`),
  ],
);
