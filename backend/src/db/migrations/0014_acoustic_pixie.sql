CREATE TABLE "profit_payment_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profit_payment_id" uuid NOT NULL,
	"purchase_id" uuid NOT NULL,
	"allocated_amount" numeric(14, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_profit_pay_alloc_amount_pos" CHECK ("profit_payment_allocations"."allocated_amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "profit_payment_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profit_payment_id" uuid NOT NULL,
	"original_filename" varchar(255) NOT NULL,
	"storage_key" varchar(255) NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"sha256_checksum" varchar(64) NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_profit_pay_att_size_pos" CHECK ("profit_payment_attachments"."file_size_bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "profit_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"voucher_no" varchar(40) NOT NULL,
	"supplier_id" uuid,
	"payment_date" date NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"payment_method" varchar(20) NOT NULL,
	"reference_no" varchar(100),
	"notes" text,
	"status" varchar(20) DEFAULT 'COMPLETED' NOT NULL,
	"paid_by" uuid NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profit_payments_voucher_no_unique" UNIQUE("voucher_no"),
	CONSTRAINT "chk_profit_payments_amount_pos" CHECK ("profit_payments"."amount" > 0),
	CONSTRAINT "chk_profit_payments_method" CHECK ("profit_payments"."payment_method" IN ('CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD')),
	CONSTRAINT "chk_profit_payments_status" CHECK ("profit_payments"."status" IN ('COMPLETED', 'VOIDED'))
);
--> statement-breakpoint
ALTER TABLE "profit_payment_allocations" ADD CONSTRAINT "profit_payment_allocations_profit_payment_id_profit_payments_id_fk" FOREIGN KEY ("profit_payment_id") REFERENCES "public"."profit_payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profit_payment_allocations" ADD CONSTRAINT "profit_payment_allocations_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profit_payment_attachments" ADD CONSTRAINT "profit_payment_attachments_profit_payment_id_profit_payments_id_fk" FOREIGN KEY ("profit_payment_id") REFERENCES "public"."profit_payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profit_payment_attachments" ADD CONSTRAINT "profit_payment_attachments_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profit_payments" ADD CONSTRAINT "profit_payments_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profit_payments" ADD CONSTRAINT "profit_payments_paid_by_users_id_fk" FOREIGN KEY ("paid_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profit_payments" ADD CONSTRAINT "profit_payments_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_profit_pay_alloc_payment_id" ON "profit_payment_allocations" USING btree ("profit_payment_id");--> statement-breakpoint
CREATE INDEX "idx_profit_pay_alloc_purchase_id" ON "profit_payment_allocations" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "idx_profit_pay_att_payment_id" ON "profit_payment_attachments" USING btree ("profit_payment_id");--> statement-breakpoint
CREATE INDEX "idx_profit_payments_supplier_id" ON "profit_payments" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "idx_profit_payments_date" ON "profit_payments" USING btree ("payment_date");--> statement-breakpoint
CREATE INDEX "idx_profit_payments_status" ON "profit_payments" USING btree ("status");