import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  numeric,
  integer,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { customers } from "./customers.js";
import { purchases } from "./purchases.js";
import { sales } from "./sales.js";
import { suppliers } from "./suppliers.js";
import { users } from "./users.js";

export const customerPayments = pgTable(
  "customer_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    receiptNo: varchar("receipt_no", { length: 40 }).notNull().unique(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    saleId: uuid("sale_id").references(() => sales.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    paymentMethod: varchar("payment_method", { length: 20 }).notNull(), // CASH | BKASH | NAGAD | BANK | CARD
    referenceNo: varchar("reference_no", { length: 100 }),
    notes: text("notes"),
    status: varchar("status", { length: 20 }).notNull().default("COMPLETED"), // COMPLETED | VOIDED
    receivedBy: uuid("received_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason"),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_customer_payments_customer_id").on(table.customerId),
    index("idx_customer_payments_sale_id").on(table.saleId),
    index("idx_customer_payments_paid_at").on(table.paidAt),
    check("chk_customer_payments_amount_pos", sql`${table.amount} > 0`),
    check(
      "chk_customer_payments_method",
      sql`${table.paymentMethod} IN ('CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD')`,
    ),
    check("chk_customer_payments_status", sql`${table.status} IN ('COMPLETED', 'VOIDED')`),
  ],
);

export const customerPaymentAllocations = pgTable(
  "customer_payment_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerPaymentId: uuid("customer_payment_id")
      .notNull()
      .references(() => customerPayments.id, { onDelete: "cascade" }),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "restrict" }),
    allocatedAmount: numeric("allocated_amount", { precision: 14, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_customer_pay_alloc_payment").on(table.customerPaymentId),
    index("idx_customer_pay_alloc_sale").on(table.saleId),
    check("chk_customer_pay_alloc_amount_pos", sql`${table.allocatedAmount} > 0`),
  ],
);

export const supplierPayments = pgTable(
  "supplier_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    voucherNo: varchar("voucher_no", { length: 40 }).notNull().unique(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    purchaseId: uuid("purchase_id").references(() => purchases.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    paymentMethod: varchar("payment_method", { length: 20 }).notNull(), // CASH | BKASH | NAGAD | BANK | CARD
    referenceNo: varchar("reference_no", { length: 100 }),
    notes: text("notes"),
    status: varchar("status", { length: 20 }).notNull().default("COMPLETED"), // COMPLETED | VOIDED
    paidBy: uuid("paid_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason"),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_supplier_payments_supplier_id").on(table.supplierId),
    index("idx_supplier_payments_purchase_id").on(table.purchaseId),
    index("idx_supplier_payments_paid_at").on(table.paidAt),
    check("chk_supplier_payments_amount_pos", sql`${table.amount} > 0`),
    check(
      "chk_supplier_payments_method",
      sql`${table.paymentMethod} IN ('CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD')`,
    ),
    check("chk_supplier_payments_status", sql`${table.status} IN ('COMPLETED', 'VOIDED')`),
  ],
);

export const supplierPaymentAllocations = pgTable(
  "supplier_payment_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    supplierPaymentId: uuid("supplier_payment_id")
      .notNull()
      .references(() => supplierPayments.id, { onDelete: "cascade" }),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "restrict" }),
    allocatedAmount: numeric("allocated_amount", { precision: 14, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_supplier_pay_alloc_payment_id").on(table.supplierPaymentId),
    index("idx_supplier_pay_alloc_purchase_id").on(table.purchaseId),
    check("chk_supplier_pay_alloc_amount_pos", sql`${table.allocatedAmount} > 0`),
  ],
);

export const supplierPaymentAttachments = pgTable(
  "supplier_payment_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    supplierPaymentId: uuid("supplier_payment_id")
      .notNull()
      .references(() => supplierPayments.id, { onDelete: "cascade" }),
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
    index("idx_supplier_pay_att_payment_id").on(table.supplierPaymentId),
    check("chk_supplier_pay_att_size_pos", sql`${table.fileSizeBytes} > 0`),
  ],
);
