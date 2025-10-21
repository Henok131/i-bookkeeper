-- Plans and system settings, plus profiles.suspended
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='suspended') THEN
    ALTER TABLE public.profiles ADD COLUMN suspended BOOLEAN DEFAULT false;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  upload_limit INTEGER NOT NULL DEFAULT 0,
  visibility BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "plans_read" ON public.plans FOR SELECT USING (true);
CREATE POLICY IF NOT EXISTS "plans_admin" ON public.plans FOR ALL USING (
  public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'owner')
) WITH CHECK (
  public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'owner')
);

CREATE TABLE IF NOT EXISTS public.system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  maintenance_mode BOOLEAN NOT NULL DEFAULT false,
  upload_warning_threshold INTEGER NOT NULL DEFAULT 80,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "system_settings_read" ON public.system_settings FOR SELECT USING (true);
CREATE POLICY IF NOT EXISTS "system_settings_admin" ON public.system_settings FOR ALL USING (
  public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'owner')
) WITH CHECK (
  public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'owner')
);
