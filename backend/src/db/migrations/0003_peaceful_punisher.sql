ALTER TABLE "categories" DROP CONSTRAINT "categories_name_unique";--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "subcategory_id" uuid;--> statement-breakpoint
ALTER TABLE "purchase_items" ADD COLUMN "suggested_single_price" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "purchase_items" ADD COLUMN "suggested_bulk_price" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_categories_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_subcategory_id_categories_id_fk" FOREIGN KEY ("subcategory_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_categories_parent_id" ON "categories" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_products_subcategory_id" ON "products" USING btree ("subcategory_id");--> statement-breakpoint
ALTER TABLE "purchase_items" ADD CONSTRAINT "chk_purchase_items_single_nonneg" CHECK ("purchase_items"."suggested_single_price" IS NULL OR "purchase_items"."suggested_single_price" >= 0);--> statement-breakpoint
ALTER TABLE "purchase_items" ADD CONSTRAINT "chk_purchase_items_bulk_nonneg" CHECK ("purchase_items"."suggested_bulk_price" IS NULL OR "purchase_items"."suggested_bulk_price" >= 0);