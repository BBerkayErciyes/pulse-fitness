CREATE TABLE "subscription_freezes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_days" integer NOT NULL,
	"frozen_from" timestamp with time zone NOT NULL,
	"frozen_until" timestamp with time zone NOT NULL,
	"base_period_end" timestamp with time zone NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_freezes_status_chk" CHECK ("subscription_freezes"."status" IN ('pending', 'applied')),
	CONSTRAINT "subscription_freezes_days_chk" CHECK ("subscription_freezes"."requested_days" BETWEEN 1 AND 30),
	CONSTRAINT "subscription_freezes_window_chk" CHECK ("subscription_freezes"."frozen_until" >= "subscription_freezes"."frozen_from")
);
--> statement-breakpoint
ALTER TABLE "subscription_freezes" ADD CONSTRAINT "subscription_freezes_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_freezes" ADD CONSTRAINT "subscription_freezes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_freezes" ADD CONSTRAINT "subscription_freezes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subscription_freezes_user_id_idx" ON "subscription_freezes" USING btree ("user_id","frozen_from");--> statement-breakpoint
CREATE INDEX "subscription_freezes_subscription_id_idx" ON "subscription_freezes" USING btree ("subscription_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_freezes_one_pending_idx" ON "subscription_freezes" USING btree ("subscription_id") WHERE "subscription_freezes"."status" = 'pending';--> statement-breakpoint
-- Members see their own freezes, staff see all. Only the server writes.
REVOKE ALL ON public.subscription_freezes FROM anon, authenticated;
--> statement-breakpoint
-- Not granted: created_by.
GRANT SELECT (id, subscription_id, user_id, status, requested_days, frozen_from, frozen_until, base_period_end, created_at)
  ON public.subscription_freezes TO authenticated;
--> statement-breakpoint
ALTER TABLE public.subscription_freezes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY subscription_freezes_select_own_or_staff ON public.subscription_freezes
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_staff()));
