-- Existing members signed up on Turkish pages, so they keep Turkish. English
-- is the default for everyone after them.
ALTER TABLE "users" ADD COLUMN "locale" text DEFAULT 'tr' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "locale" SET DEFAULT 'en';--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_locale_chk" CHECK ("users"."locale" IN ('en', 'tr'));
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- The signup form passes the language of the page in the user metadata. Any
-- other value falls back to English, so a direct API signup still succeeds.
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
  INSERT INTO public.users (id, first_name, last_name, phone, locale)
  VALUES (
    NEW.id,
    left(COALESCE(NEW.raw_user_meta_data ->> 'first_name', ''), 50),
    left(COALESCE(NEW.raw_user_meta_data ->> 'last_name', ''), 50),
    CASE WHEN raw_phone ~ '^\+[1-9][0-9]{7,14}$' THEN raw_phone END,
    CASE WHEN NEW.raw_user_meta_data ->> 'locale' = 'tr' THEN 'tr' ELSE 'en' END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

-- Supabase Auth picks the language of its e-mails from the metadata, so it has
-- to agree with the column for existing members as well.
UPDATE auth.users SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || '{"locale":"tr"}'::jsonb
WHERE NOT COALESCE(raw_user_meta_data, '{}'::jsonb) ? 'locale';
--> statement-breakpoint

-- Members may read their language; the server writes it (POST /api/locale).
GRANT SELECT (locale) ON public.users TO authenticated;
