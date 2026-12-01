ALTER TABLE "purchases" ADD COLUMN "other_cost_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "other_cost_note" varchar(255);--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "chk_purchases_other_cost_nonneg" CHECK ("purchases"."other_cost_amount" >= 0);