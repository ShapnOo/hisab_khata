CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid,
	"sku" varchar(64) NOT NULL,
	"barcode" varchar(80),
	"name" varchar(160) NOT NULL,
	"description" text,
	"unit_label" varchar(24) DEFAULT 'pc' NOT NULL,
	"suggested_single_price" numeric(14, 2) NOT NULL,
	"suggested_bulk_price" numeric(14, 2) NOT NULL,
	"min_single_price" numeric(14, 2),
	"min_bulk_price" numeric(14, 2),
	"weighted_avg_cost" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"latest_purchase_cost" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"current_stock" numeric(14, 3) DEFAULT '0.000' NOT NULL,
	"reorder_level" numeric(14, 3) DEFAULT '5.000' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_sku_unique" UNIQUE("sku"),
	CONSTRAINT "chk_products_single_price_nonneg" CHECK ("products"."suggested_single_price" >= 0),
	CONSTRAINT "chk_products_bulk_price_nonneg" CHECK ("products"."suggested_bulk_price" >= 0),
	CONSTRAINT "chk_products_min_single_nonneg" CHECK ("products"."min_single_price" IS NULL OR "products"."min_single_price" >= 0),
	CONSTRAINT "chk_products_min_bulk_nonneg" CHECK ("products"."min_bulk_price" IS NULL OR "products"."min_bulk_price" >= 0),
	CONSTRAINT "chk_products_avg_cost_nonneg" CHECK ("products"."weighted_avg_cost" >= 0),
	CONSTRAINT "chk_products_latest_cost_nonneg" CHECK ("products"."latest_purchase_cost" >= 0),
	CONSTRAINT "chk_products_stock_nonneg" CHECK ("products"."current_stock" >= 0),
	CONSTRAINT "chk_products_reorder_nonneg" CHECK ("products"."reorder_level" >= 0)
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(140) NOT NULL,
	"phone" varchar(30),
	"company_name" varchar(160),
	"address" text,
	"notes" text,
	"opening_payable" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"current_payable" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_suppliers_opening_payable_nonneg" CHECK ("suppliers"."opening_payable" >= 0),
	CONSTRAINT "chk_suppliers_current_payable_nonneg" CHECK ("suppliers"."current_payable" >= 0)
);
--> statement-breakpoint
CREATE TABLE "purchase_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_id" uuid NOT NULL,
	"original_filename" varchar(255) NOT NULL,
	"storage_key" varchar(255) NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"file_size_bytes" bigint NOT NULL,
	"sha256_checksum" varchar(64) NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_attachments_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "chk_purchase_attachments_size_pos" CHECK ("purchase_attachments"."file_size_bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "purchase_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"qty" numeric(14, 3) NOT NULL,
	"unit_cost" numeric(14, 2) NOT NULL,
	"line_total" numeric(14, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_purchase_items_qty_pos" CHECK ("purchase_items"."qty" > 0),
	CONSTRAINT "chk_purchase_items_cost_nonneg" CHECK ("purchase_items"."unit_cost" >= 0),
	CONSTRAINT "chk_purchase_items_total_nonneg" CHECK ("purchase_items"."line_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_no" varchar(40) NOT NULL,
	"supplier_id" uuid NOT NULL,
	"supplier_invoice_no" varchar(100),
	"purchase_date" date NOT NULL,
	"total_amount" numeric(14, 2) NOT NULL,
	"paid_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"due_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"payment_status" varchar(20) NOT NULL,
	"status" varchar(20) DEFAULT 'COMPLETED' NOT NULL,
	"notes" text,
	"created_by" uuid NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchases_purchase_no_unique" UNIQUE("purchase_no"),
	CONSTRAINT "chk_purchases_total_nonneg" CHECK ("purchases"."total_amount" >= 0),
	CONSTRAINT "chk_purchases_paid_nonneg" CHECK ("purchases"."paid_amount" >= 0),
	CONSTRAINT "chk_purchases_due_nonneg" CHECK ("purchases"."due_amount" >= 0),
	CONSTRAINT "chk_purchases_balance_eq" CHECK ("purchases"."paid_amount" + "purchases"."due_amount" = "purchases"."total_amount"),
	CONSTRAINT "chk_purchases_payment_status" CHECK ("purchases"."payment_status" IN ('PAID', 'PARTIAL', 'DUE')),
	CONSTRAINT "chk_purchases_status" CHECK ("purchases"."status" IN ('COMPLETED', 'VOIDED'))
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(140) NOT NULL,
	"phone" varchar(30),
	"customer_type" varchar(20) DEFAULT 'RETAIL' NOT NULL,
	"address" text,
	"credit_limit" numeric(14, 2),
	"opening_due" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"current_due" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"is_walk_in" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_phone_unique" UNIQUE("phone"),
	CONSTRAINT "chk_customers_type" CHECK ("customers"."customer_type" IN ('RETAIL', 'WHOLESALE', 'BOTH')),
	CONSTRAINT "chk_customers_credit_limit_nonneg" CHECK ("customers"."credit_limit" IS NULL OR "customers"."credit_limit" >= 0),
	CONSTRAINT "chk_customers_opening_due_nonneg" CHECK ("customers"."opening_due" >= 0),
	CONSTRAINT "chk_customers_current_due_nonneg" CHECK ("customers"."current_due" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sale_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"sale_mode" varchar(16) NOT NULL,
	"qty" numeric(14, 3) NOT NULL,
	"suggested_price_snapshot" numeric(14, 2) NOT NULL,
	"unit_price" numeric(14, 2) NOT NULL,
	"unit_cost_snapshot" numeric(14, 2) NOT NULL,
	"line_total" numeric(14, 2) NOT NULL,
	"is_below_suggested" boolean DEFAULT false NOT NULL,
	"is_below_cost" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_sale_items_mode" CHECK ("sale_items"."sale_mode" IN ('SINGLE', 'BULK')),
	CONSTRAINT "chk_sale_items_qty_pos" CHECK ("sale_items"."qty" > 0),
	CONSTRAINT "chk_sale_items_suggested_nonneg" CHECK ("sale_items"."suggested_price_snapshot" >= 0),
	CONSTRAINT "chk_sale_items_unit_price_nonneg" CHECK ("sale_items"."unit_price" >= 0),
	CONSTRAINT "chk_sale_items_cost_nonneg" CHECK ("sale_items"."unit_cost_snapshot" >= 0),
	CONSTRAINT "chk_sale_items_total_nonneg" CHECK ("sale_items"."line_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_no" varchar(40) NOT NULL,
	"customer_id" uuid NOT NULL,
	"default_sale_mode" varchar(16) NOT NULL,
	"subtotal_amount" numeric(14, 2) NOT NULL,
	"discount_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"total_amount" numeric(14, 2) NOT NULL,
	"paid_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"due_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"payment_status" varchar(20) NOT NULL,
	"status" varchar(20) DEFAULT 'COMPLETED' NOT NULL,
	"credit_limit_overridden" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_by" uuid NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_invoice_no_unique" UNIQUE("invoice_no"),
	CONSTRAINT "chk_sales_mode" CHECK ("sales"."default_sale_mode" IN ('SINGLE', 'BULK')),
	CONSTRAINT "chk_sales_subtotal_nonneg" CHECK ("sales"."subtotal_amount" >= 0),
	CONSTRAINT "chk_sales_discount_nonneg" CHECK ("sales"."discount_amount" >= 0),
	CONSTRAINT "chk_sales_total_nonneg" CHECK ("sales"."total_amount" >= 0),
	CONSTRAINT "chk_sales_paid_nonneg" CHECK ("sales"."paid_amount" >= 0),
	CONSTRAINT "chk_sales_due_nonneg" CHECK ("sales"."due_amount" >= 0),
	CONSTRAINT "chk_sales_balance_eq" CHECK ("sales"."paid_amount" + "sales"."due_amount" = "sales"."total_amount"),
	CONSTRAINT "chk_sales_payment_status" CHECK ("sales"."payment_status" IN ('PAID', 'PARTIAL', 'DUE')),
	CONSTRAINT "chk_sales_status" CHECK ("sales"."status" IN ('COMPLETED', 'VOIDED'))
);
--> statement-breakpoint
CREATE TABLE "customer_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receipt_no" varchar(40) NOT NULL,
	"customer_id" uuid NOT NULL,
	"sale_id" uuid,
	"amount" numeric(14, 2) NOT NULL,
	"payment_method" varchar(20) NOT NULL,
	"reference_no" varchar(100),
	"notes" text,
	"status" varchar(20) DEFAULT 'COMPLETED' NOT NULL,
	"received_by" uuid NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" text,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_payments_receipt_no_unique" UNIQUE("receipt_no"),
	CONSTRAINT "chk_customer_payments_amount_pos" CHECK ("customer_payments"."amount" > 0),
	CONSTRAINT "chk_customer_payments_method" CHECK ("customer_payments"."payment_method" IN ('CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD')),
	CONSTRAINT "chk_customer_payments_status" CHECK ("customer_payments"."status" IN ('COMPLETED', 'VOIDED'))
);
--> statement-breakpoint
CREATE TABLE "supplier_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"voucher_no" varchar(40) NOT NULL,
	"supplier_id" uuid NOT NULL,
	"purchase_id" uuid,
	"amount" numeric(14, 2) NOT NULL,
	"payment_method" varchar(20) NOT NULL,
	"reference_no" varchar(100),
	"notes" text,
	"status" varchar(20) DEFAULT 'COMPLETED' NOT NULL,
	"paid_by" uuid NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" text,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_payments_voucher_no_unique" UNIQUE("voucher_no"),
	CONSTRAINT "chk_supplier_payments_amount_pos" CHECK ("supplier_payments"."amount" > 0),
	CONSTRAINT "chk_supplier_payments_method" CHECK ("supplier_payments"."payment_method" IN ('CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD')),
	CONSTRAINT "chk_supplier_payments_status" CHECK ("supplier_payments"."status" IN ('COMPLETED', 'VOIDED'))
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"movement_type" varchar(32) NOT NULL,
	"qty_delta" numeric(14, 3) NOT NULL,
	"balance_after" numeric(14, 3) NOT NULL,
	"unit_cost" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"reference_type" varchar(40) NOT NULL,
	"reference_id" uuid,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_stock_movements_type" CHECK ("stock_movements"."movement_type" IN ('PURCHASE_IN', 'SALE_OUT', 'SALE_VOID_IN', 'PURCHASE_VOID_OUT', 'ADJUSTMENT')),
	CONSTRAINT "chk_stock_movements_qty_nonzero" CHECK ("stock_movements"."qty_delta" <> 0),
	CONSTRAINT "chk_stock_movements_balance_nonneg" CHECK ("stock_movements"."balance_after" >= 0),
	CONSTRAINT "chk_stock_movements_cost_nonneg" CHECK ("stock_movements"."unit_cost" >= 0)
);
--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_attachments" ADD CONSTRAINT "purchase_attachments_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_attachments" ADD CONSTRAINT "purchase_attachments_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_paid_by_users_id_fk" FOREIGN KEY ("paid_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_products_category_id" ON "products" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_products_name" ON "products" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_products_barcode" ON "products" USING btree ("barcode");--> statement-breakpoint
CREATE INDEX "idx_suppliers_name" ON "suppliers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_suppliers_phone" ON "suppliers" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "idx_purchase_attachments_purchase_id" ON "purchase_attachments" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_items_purchase_id" ON "purchase_items" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_items_product_id" ON "purchase_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_purchases_supplier_id" ON "purchases" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "idx_purchases_date" ON "purchases" USING btree ("purchase_date");--> statement-breakpoint
CREATE INDEX "idx_purchases_status" ON "purchases" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_customers_name" ON "customers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_customers_type" ON "customers" USING btree ("customer_type");--> statement-breakpoint
CREATE INDEX "idx_sale_items_sale_id" ON "sale_items" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "idx_sale_items_product_id" ON "sale_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_sales_customer_id" ON "sales" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "idx_sales_created_by" ON "sales" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_sales_created_at" ON "sales" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sales_status" ON "sales" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_customer_payments_customer_id" ON "customer_payments" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "idx_customer_payments_sale_id" ON "customer_payments" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "idx_customer_payments_paid_at" ON "customer_payments" USING btree ("paid_at");--> statement-breakpoint
CREATE INDEX "idx_supplier_payments_supplier_id" ON "supplier_payments" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "idx_supplier_payments_purchase_id" ON "supplier_payments" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "idx_supplier_payments_paid_at" ON "supplier_payments" USING btree ("paid_at");--> statement-breakpoint
CREATE INDEX "idx_stock_movements_product_id" ON "stock_movements" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_stock_movements_reference" ON "stock_movements" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX "idx_stock_movements_created_at" ON "stock_movements" USING btree ("created_at");