import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { purchases } from "./purchases.js";
import { suppliers } from "./suppliers.js";
import { users } from "./users.js";

export const profitPayments = pgTable(
  "profit_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    voucherNo: varchar("voucher_no", { length: 40 }).notNull().unique(),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    paymentDate: date("payment_date").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    paymentMethod: varchar("payment_method", { length: 20 }).notNull(),
    referenceNo: varchar("reference_no", { length: 100 }),
    notes: text("notes"),
    status: varchar("status", { length: 20 }).notNull().default("COMPLETED"),
    paidBy: uuid("paid_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_profit_payments_supplier_id").on(table.supplierId),
    index("idx_profit_payments_date").on(table.paymentDate),
    index("idx_profit_payments_status").on(table.status),
    check("chk_profit_payments_amount_pos", sql`${table.amount} > 0`),
    check(
      "chk_profit_payments_method",
      sql`${table.paymentMethod} IN ('CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD')`,
    ),
    check("chk_profit_payments_status", sql`${table.status} IN ('COMPLETED', 'VOIDED')`),
  ],
);

export const profitPaymentAllocations = pgTable(
  "profit_payment_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profitPaymentId: uuid("profit_payment_id")
      .notNull()
      .references(() => profitPayments.id, { onDelete: "cascade" }),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "restrict" }),
    allocatedAmount: numeric("allocated_amount", { precision: 14, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_profit_pay_alloc_payment_id").on(table.profitPaymentId),
    index("idx_profit_pay_alloc_purchase_id").on(table.purchaseId),
    check("chk_profit_pay_alloc_amount_pos", sql`${table.allocatedAmount} > 0`),
  ],
);

export const profitPaymentAttachments = pgTable(
  "profit_payment_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profitPaymentId: uuid("profit_payment_id")
      .notNull()
      .references(() => profitPayments.id, { onDelete: "cascade" }),
    originalFilename: varchar("original_filename", { length: 255 }).notNull(),
    storageKey: varchar("storage_key", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull(),
    sha256Checksum: varchar("sha256_checksum", { length: 64 }).notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_profit_pay_att_payment_id").on(table.profitPaymentId),
    check("chk_profit_pay_att_size_pos", sql`${table.fileSizeBytes} > 0`),
  ],
);
