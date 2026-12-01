import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  date,
  numeric,
  bigint,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { products } from "./products.js";
import { suppliers } from "./suppliers.js";
import { users } from "./users.js";

export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    purchaseNo: varchar("purchase_no", { length: 40 }).notNull().unique(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    supplierInvoiceNo: varchar("supplier_invoice_no", { length: 100 }),
    purchaseDate: date("purchase_date").notNull(),
    totalAmount: numeric("total_amount", { precision: 14, scale: 2 }).notNull(),
    otherCostAmount: numeric("other_cost_amount", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    otherCostNote: varchar("other_cost_note", { length: 255 }),
    paidAmount: numeric("paid_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
    dueAmount: numeric("due_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
    paymentStatus: varchar("payment_status", { length: 20 }).notNull(), // PAID | PARTIAL | DUE
    status: varchar("status", { length: 20 }).notNull().default("COMPLETED"), // COMPLETED | VOIDED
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
    index("idx_purchases_supplier_id").on(table.supplierId),
    index("idx_purchases_date").on(table.purchaseDate),
    index("idx_purchases_created_at").on(table.createdAt),
    index("idx_purchases_created_by").on(table.createdBy),
    index("idx_purchases_payment_status").on(table.paymentStatus),
    index("idx_purchases_status").on(table.status),
    check("chk_purchases_total_nonneg", sql`${table.totalAmount} >= 0`),
    check("chk_purchases_other_cost_nonneg", sql`${table.otherCostAmount} >= 0`),
    check("chk_purchases_paid_nonneg", sql`${table.paidAmount} >= 0`),
    check("chk_purchases_due_nonneg", sql`${table.dueAmount} >= 0`),
    check(
      "chk_purchases_balance_eq",
      sql`${table.paidAmount} + ${table.dueAmount} = ${table.totalAmount}`,
    ),
    check("chk_purchases_payment_status", sql`${table.paymentStatus} IN ('PAID', 'PARTIAL', 'DUE')`),
    check("chk_purchases_status", sql`${table.status} IN ('COMPLETED', 'VOIDED')`),
  ],
);

export const purchaseItems = pgTable(
  "purchase_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    qty: numeric("qty", { precision: 14, scale: 3 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 14, scale: 2 }).notNull(),
    lineTotal: numeric("line_total", { precision: 14, scale: 2 }).notNull(),
    suggestedSinglePrice: numeric("suggested_single_price", { precision: 14, scale: 2 }),
    suggestedBulkPrice: numeric("suggested_bulk_price", { precision: 14, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_purchase_items_purchase_id").on(table.purchaseId),
    index("idx_purchase_items_product_id").on(table.productId),
    check("chk_purchase_items_qty_pos", sql`${table.qty} > 0`),
    check("chk_purchase_items_cost_nonneg", sql`${table.unitCost} >= 0`),
    check("chk_purchase_items_total_nonneg", sql`${table.lineTotal} >= 0`),
    check(
      "chk_purchase_items_single_nonneg",
      sql`${table.suggestedSinglePrice} IS NULL OR ${table.suggestedSinglePrice} >= 0`,
    ),
    check(
      "chk_purchase_items_bulk_nonneg",
      sql`${table.suggestedBulkPrice} IS NULL OR ${table.suggestedBulkPrice} >= 0`,
    ),
  ],
);

export const purchaseAttachments = pgTable(
  "purchase_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    originalFilename: varchar("original_filename", { length: 255 }).notNull(),
    storageKey: varchar("storage_key", { length: 255 }).notNull().unique(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    fileSizeBytes: bigint("file_size_bytes", { mode: "number" }).notNull(),
    sha256Checksum: varchar("sha256_checksum", { length: 64 }).notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_purchase_attachments_purchase_id").on(table.purchaseId),
    check("chk_purchase_attachments_size_pos", sql`${table.fileSizeBytes} > 0`),
  ],
);
