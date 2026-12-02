CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expense_no" varchar(40) NOT NULL,
	"expense_date" date NOT NULL,
	"category" varchar(80) NOT NULL,
	"title" varchar(160) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"payment_method" varchar(24) NOT NULL,
	"reference_no" varchar(80),
	"notes" text,
	"status" varchar(20) DEFAULT 'COMPLETED' NOT NULL,
	"void_reason" text,
	"voided_by" uuid,
	"voided_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_expense_no_unique" UNIQUE("expense_no"),
	CONSTRAINT "chk_expenses_amount_pos" CHECK ("expenses"."amount" > 0),
	CONSTRAINT "chk_expenses_method" CHECK ("expenses"."payment_method" IN ('CASH', 'BANK', 'BKASH', 'NAGAD', 'CARD', 'OTHER')),
	CONSTRAINT "chk_expenses_status" CHECK ("expenses"."status" IN ('COMPLETED', 'VOIDED'))
);
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_expenses_date" ON "expenses" USING btree ("expense_date");--> statement-breakpoint
CREATE INDEX "idx_expenses_category" ON "expenses" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_expenses_status" ON "expenses" USING btree ("status");