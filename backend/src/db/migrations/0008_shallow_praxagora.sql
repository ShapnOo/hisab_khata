CREATE TABLE "purchase_return_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_return_id" uuid NOT NULL,
	"purchase_item_id" uuid,
	"product_id" uuid NOT NULL,
	"return_qty" numeric(14, 3) NOT NULL,
	"unit_cost_snapshot" numeric(14, 2) NOT NULL,
	"return_amount" numeric(14, 2) NOT NULL,
	CONSTRAINT "chk_purchase_return_items_qty_pos" CHECK ("purchase_return_items"."return_qty" > 0),
	CONSTRAINT "chk_purchase_return_items_cost_nonneg" CHECK ("purchase_return_items"."unit_cost_snapshot" >= 0),
	CONSTRAINT "chk_purchase_return_items_amt_nonneg" CHECK ("purchase_return_items"."return_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "purchase_returns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"return_no" varchar(40) NOT NULL,
	"purchase_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"total_return_amount" numeric(14, 2) NOT NULL,
	"due_reduced_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"cash_refund_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"reason" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_returns_return_no_unique" UNIQUE("return_no"),
	CONSTRAINT "chk_purchase_returns_total_nonneg" CHECK ("purchase_returns"."total_return_amount" >= 0),
	CONSTRAINT "chk_purchase_returns_due_nonneg" CHECK ("purchase_returns"."due_reduced_amount" >= 0),
	CONSTRAINT "chk_purchase_returns_cash_nonneg" CHECK ("purchase_returns"."cash_refund_amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "stock_movements" DROP CONSTRAINT "chk_stock_movements_type";--> statement-breakpoint
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_purchase_return_id_purchase_returns_id_fk" FOREIGN KEY ("purchase_return_id") REFERENCES "public"."purchase_returns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_purchase_item_id_purchase_items_id_fk" FOREIGN KEY ("purchase_item_id") REFERENCES "public"."purchase_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_purchase_return_items_return_id" ON "purchase_return_items" USING btree ("purchase_return_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_return_items_product_id" ON "purchase_return_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_returns_purchase_id" ON "purchase_returns" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_returns_supplier_id" ON "purchase_returns" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_returns_created_at" ON "purchase_returns" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "chk_stock_movements_type" CHECK ("stock_movements"."movement_type" IN ('PURCHASE_IN', 'SALE_OUT', 'SALE_VOID_IN', 'PURCHASE_VOID_OUT', 'PURCHASE_RETURN_OUT', 'ADJUSTMENT'));