import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  pgTable,
  uuid,
  varchar,
  text,
  numeric,
  boolean,
  timestamp,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, {
      onDelete: "restrict",
    }),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_categories_parent_id").on(table.parentId),
    uniqueIndex("uq_categories_parent_name").on(table.parentId, table.name),
  ],
);

export const brands = pgTable("brands", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    subcategoryId: uuid("subcategory_id").references(() => categories.id, { onDelete: "set null" }),
    brandId: uuid("brand_id").references(() => brands.id, { onDelete: "set null" }),
    sku: varchar("sku", { length: 64 }).notNull().unique(),
    barcode: varchar("barcode", { length: 80 }),
    name: varchar("name", { length: 160 }).notNull(),
    nameBn: varchar("name_bn", { length: 180 }),
    description: text("description"),
    unitLabel: varchar("unit_label", { length: 24 }).notNull().default("pc"),
    suggestedSinglePrice: numeric("suggested_single_price", { precision: 14, scale: 2 }).notNull(),
    suggestedBulkPrice: numeric("suggested_bulk_price", { precision: 14, scale: 2 }).notNull(),
    minSinglePrice: numeric("min_single_price", { precision: 14, scale: 2 }),
    minBulkPrice: numeric("min_bulk_price", { precision: 14, scale: 2 }),
    weightedAvgCost: numeric("weighted_avg_cost", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    latestPurchaseCost: numeric("latest_purchase_cost", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    currentStock: numeric("current_stock", { precision: 14, scale: 3 })
      .notNull()
      .default("0.000"),
    reorderLevel: numeric("reorder_level", { precision: 14, scale: 3 })
      .notNull()
      .default("5.000"),
    isActive: boolean("is_active").notNull().default(true),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_products_category_id").on(table.categoryId),
    index("idx_products_subcategory_id").on(table.subcategoryId),
    index("idx_products_brand_id").on(table.brandId),
    index("idx_products_name").on(table.name),
    index("idx_products_barcode").on(table.barcode),
    index("idx_products_deleted_at").on(table.deletedAt),
    check("chk_products_single_price_nonneg", sql`${table.suggestedSinglePrice} >= 0`),
    check("chk_products_bulk_price_nonneg", sql`${table.suggestedBulkPrice} >= 0`),
    check(
      "chk_products_min_single_nonneg",
      sql`${table.minSinglePrice} IS NULL OR ${table.minSinglePrice} >= 0`,
    ),
    check(
      "chk_products_min_bulk_nonneg",
      sql`${table.minBulkPrice} IS NULL OR ${table.minBulkPrice} >= 0`,
    ),
    check("chk_products_avg_cost_nonneg", sql`${table.weightedAvgCost} >= 0`),
    check("chk_products_latest_cost_nonneg", sql`${table.latestPurchaseCost} >= 0`),
    check("chk_products_stock_nonneg", sql`${table.currentStock} >= 0`),
    check("chk_products_reorder_nonneg", sql`${table.reorderLevel} >= 0`),
  ],
);
