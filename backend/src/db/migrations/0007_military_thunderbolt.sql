CREATE TABLE "sale_return_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_return_id" uuid NOT NULL,
	"sale_item_id" uuid,
	"product_id" uuid NOT NULL,
	"return_qty" numeric(14, 3) NOT NULL,
	"unit_price_snapshot" numeric(14, 2) NOT NULL,
	"return_amount" numeric(14, 2) NOT NULL,
	CONSTRAINT "chk_sale_return_items_qty_pos" CHECK ("sale_return_items"."return_qty" > 0),
	CONSTRAINT "chk_sale_return_items_price_nonneg" CHECK ("sale_return_items"."unit_price_snapshot" >= 0),
	CONSTRAINT "chk_sale_return_items_amount_nonneg" CHECK ("sale_return_items"."return_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sale_returns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"return_no" varchar(40) NOT NULL,
	"sale_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"total_return_amount" numeric(14, 2) NOT NULL,
	"due_reduced_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"cash_refund_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"is_full_return" boolean DEFAULT false NOT NULL,
	"reason" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sale_returns_return_no_unique" UNIQUE("return_no"),
	CONSTRAINT "chk_sale_returns_total_pos" CHECK ("sale_returns"."total_return_amount" > 0),
	CONSTRAINT "chk_sale_returns_due_nonneg" CHECK ("sale_returns"."due_reduced_amount" >= 0),
	CONSTRAINT "chk_sale_returns_refund_nonneg" CHECK ("sale_returns"."cash_refund_amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "sale_return_items" ADD CONSTRAINT "sale_return_items_sale_return_id_sale_returns_id_fk" FOREIGN KEY ("sale_return_id") REFERENCES "public"."sale_returns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_return_items" ADD CONSTRAINT "sale_return_items_sale_item_id_sale_items_id_fk" FOREIGN KEY ("sale_item_id") REFERENCES "public"."sale_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_return_items" ADD CONSTRAINT "sale_return_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_returns" ADD CONSTRAINT "sale_returns_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_returns" ADD CONSTRAINT "sale_returns_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_returns" ADD CONSTRAINT "sale_returns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_sale_return_items_return_id" ON "sale_return_items" USING btree ("sale_return_id");--> statement-breakpoint
CREATE INDEX "idx_sale_return_items_product_id" ON "sale_return_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_sale_returns_sale_id" ON "sale_returns" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "idx_sale_returns_customer_id" ON "sale_returns" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "idx_sale_returns_created_at" ON "sale_returns" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sessions_expires_at" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_entity" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "idx_idempotency_expires_at" ON "idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_categories_parent_name" ON "categories" USING btree ("parent_id","name");--> statement-breakpoint
CREATE INDEX "idx_products_deleted_at" ON "products" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX "idx_purchases_created_at" ON "purchases" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_purchases_created_by" ON "purchases" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_purchases_payment_status" ON "purchases" USING btree ("payment_status");--> statement-breakpoint
CREATE INDEX "idx_sales_payment_status" ON "sales" USING btree ("payment_status");--> statement-breakpoint
CREATE INDEX "idx_stock_movements_product_created" ON "stock_movements" USING btree ("product_id","created_at");--> statement-breakpoint
ALTER TABLE "user_permission_overrides" ADD CONSTRAINT "chk_user_perm_overrides_effect" CHECK ("user_permission_overrides"."effect" IN ('GRANT', 'REVOKE'));--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "chk_audit_logs_severity" CHECK ("audit_logs"."severity" IN ('INFO', 'WARN', 'CRITICAL'));