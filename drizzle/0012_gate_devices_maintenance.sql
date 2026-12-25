CREATE TABLE "gate_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "gate_devices_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
ALTER TABLE "gate_devices" ADD CONSTRAINT "gate_devices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gate_devices_created_at_idx" ON "gate_devices" USING btree ("created_at");--> statement-breakpoint
REVOKE ALL ON public.gate_devices FROM anon, authenticated;
--> statement-breakpoint
ALTER TABLE public.gate_devices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Supabase grants new tables to the API roles by default. Turn that off, so a
-- table added later is private until a migration grants access on purpose.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
--> statement-breakpoint

-- Daily maintenance job. Uses the same Vault secrets as the reminder job
-- (drizzle/0009) and is a logged no-op until they are set.
CREATE OR REPLACE FUNCTION public.run_maintenance()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  app_url text;
  cron_secret text;
BEGIN
  SELECT decrypted_secret INTO app_url FROM vault.decrypted_secrets WHERE name = 'pulse_app_url';
  SELECT decrypted_secret INTO cron_secret FROM vault.decrypted_secrets WHERE name = 'pulse_cron_secret';
  IF app_url IS NULL OR cron_secret IS NULL THEN
    RAISE NOTICE 'maintenance skipped: pulse_app_url / pulse_cron_secret not set in Vault';
    RETURN NULL;
  END IF;

  RETURN net.http_post(
    url := rtrim(app_url, '/') || '/api/cron/maintenance',
    headers := jsonb_build_object('Authorization', 'Bearer ' || cron_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
END;
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.run_maintenance() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
SELECT cron.schedule('pulse-maintenance', '15 2 * * *', 'SELECT public.run_maintenance()');
