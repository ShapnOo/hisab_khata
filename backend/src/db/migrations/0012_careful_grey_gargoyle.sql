CREATE TABLE "bill_submission_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bill_submission_id" uuid NOT NULL,
	"purchase_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bill_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_no" varchar(40) NOT NULL,
	"submission_date" date NOT NULL,
	"title" varchar(160) NOT NULL,
	"supplier_id" uuid,
	"total_purchase_cost" numeric(14, 2) NOT NULL,
	"total_other_cost" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"total_landed_cost" numeric(14, 2) NOT NULL,
	"expected_single_sale_value" numeric(14, 2) NOT NULL,
	"expected_bulk_sale_value" numeric(14, 2) NOT NULL,
	"estimated_profit" numeric(14, 2) NOT NULL,
	"notes" text,
	"status" varchar(24) DEFAULT 'SUBMITTED' NOT NULL,
	"void_reason" text,
	"voided_by" uuid,
	"voided_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bill_submissions_submission_no_unique" UNIQUE("submission_no"),
	CONSTRAINT "chk_bill_submissions_status" CHECK ("bill_submissions"."status" IN ('SUBMITTED', 'APPROVED', 'PAID', 'VOIDED'))
);
--> statement-breakpoint
ALTER TABLE "bill_submission_purchases" ADD CONSTRAINT "bill_submission_purchases_bill_submission_id_bill_submissions_id_fk" FOREIGN KEY ("bill_submission_id") REFERENCES "public"."bill_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_submission_purchases" ADD CONSTRAINT "bill_submission_purchases_purchase_id_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_submissions" ADD CONSTRAINT "bill_submissions_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_submissions" ADD CONSTRAINT "bill_submissions_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_submissions" ADD CONSTRAINT "bill_submissions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_bill_submission_purchase" ON "bill_submission_purchases" USING btree ("bill_submission_id","purchase_id");--> statement-breakpoint
CREATE INDEX "idx_bsp_purchase_id" ON "bill_submission_purchases" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "idx_bill_submissions_date" ON "bill_submissions" USING btree ("submission_date");--> statement-breakpoint
CREATE INDEX "idx_bill_submissions_supplier_id" ON "bill_submissions" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "idx_bill_submissions_status" ON "bill_submissions" USING btree ("status");