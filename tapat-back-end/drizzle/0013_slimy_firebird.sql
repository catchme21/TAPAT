ALTER TYPE "public"."saf_due_status" ADD VALUE 'cancelled';--> statement-breakpoint
ALTER TABLE "saf_dues" DROP CONSTRAINT "saf_dues_year_student";--> statement-breakpoint
ALTER TABLE "saf_dues" ADD COLUMN "semester" "semester" DEFAULT '1st' NOT NULL;--> statement-breakpoint
ALTER TABLE "saf_dues" ADD COLUMN "manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "saf_dues" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "school_years" ADD COLUMN "fee_1st" numeric(12, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "school_years" ADD COLUMN "fee_2nd" numeric(12, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "saf_dues" ADD CONSTRAINT "saf_dues_year_sem_student" UNIQUE("school_year","semester","student_user_id");