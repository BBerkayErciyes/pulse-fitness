CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL,
	"count" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "past_due_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "webhook_events" ADD COLUMN "attempts" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE INDEX "rate_limits_window_start_idx" ON "rate_limits" USING btree ("window_start");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_name_length_chk" CHECK (char_length("users"."first_name") <= 50 AND char_length("users"."last_name") <= 50) NOT VALID;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_phone_format_chk" CHECK ("users"."phone" IS NULL OR "users"."phone" ~ '^\+[1-9][0-9]{7,14}$') NOT VALID;
--> statement-breakpoint
-- NOT VALID above: the rules bind every new write but do not fail the
-- migration on rows written before they existed.

-- ---------------------------------------------------------------------------
-- 1. Grace period: the real start of old past_due episodes is unknown, so they
--    get the full grace period from the moment this migration runs.
-- ---------------------------------------------------------------------------
UPDATE public.subscriptions SET past_due_since = now() WHERE status = 'past_due';
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 2. The signup trigger takes names and phone from client-controlled metadata.
--    Trim them to the new limits so a direct API signup still succeeds.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  raw_phone text := COALESCE(NULLIF(NEW.phone, ''), NEW.raw_user_meta_data ->> 'phone');
BEGIN
  INSERT INTO public.users (id, first_name, last_name, phone)
  VALUES (
    NEW.id,
    left(COALESCE(NEW.raw_user_meta_data ->> 'first_name', ''), 50),
    left(COALESCE(NEW.raw_user_meta_data ->> 'last_name', ''), 50),
    CASE WHEN raw_phone ~ '^\+[1-9][0-9]{7,14}$' THEN raw_phone END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 3. Column privileges. RLS decides which rows a client sees; these grants
--    decide which columns. Everything left out is read by the server only.
-- ---------------------------------------------------------------------------
REVOKE SELECT ON public.users, public.subscriptions, public.access_logs, public.user_consents FROM authenticated;
--> statement-breakpoint
-- Not granted: stripe_customer_id.
GRANT SELECT (id, first_name, last_name, phone, role, created_at, updated_at) ON public.users TO authenticated;
--> statement-breakpoint
-- Not granted: stripe_subscription_id.
GRANT SELECT (id, user_id, plan_id, status, current_period_start, current_period_end, cancel_at_period_end,
  canceled_at, past_due_since, pause_resumes_at, created_at, updated_at) ON public.subscriptions TO authenticated;
--> statement-breakpoint
-- Not granted: note and actor_id (staff remarks about the member), token_id.
GRANT SELECT (id, user_id, gate_id, granted, reason, created_at) ON public.access_logs TO authenticated;
--> statement-breakpoint
-- Not granted: ip_address and user_agent.
GRANT SELECT (id, user_id, document, version, accepted_at) ON public.user_consents TO authenticated;
--> statement-breakpoint
-- Front-desk staff have no use for consent records.
DROP POLICY IF EXISTS user_consents_select_own_or_staff ON public.user_consents;
--> statement-breakpoint
CREATE POLICY user_consents_select_own_or_admin ON public.user_consents
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 4. Rate limit counters: server only.
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.rate_limits FROM anon, authenticated;
--> statement-breakpoint
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 5. Reduce webhook payloads stored before this migration to object ids.
-- ---------------------------------------------------------------------------
UPDATE public.webhook_events
SET payload = jsonb_strip_nulls(jsonb_build_object(
  'subscriptionId', COALESCE(
    CASE WHEN type LIKE 'customer.subscription.%' THEN payload #>> '{data,object,id}' END,
    payload #>> '{data,object,subscription}'),
  'userIdHint', payload #>> '{data,object,client_reference_id}'
))
WHERE payload ? 'data';
