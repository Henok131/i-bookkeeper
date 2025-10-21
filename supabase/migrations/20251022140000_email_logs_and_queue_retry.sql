-- Extend email_queue with retry and sent_at, add email_logs
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='email_queue' AND column_name='retries') THEN
    ALTER TABLE public.email_queue ADD COLUMN retries INTEGER DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='email_queue' AND column_name='sent_at') THEN
    ALTER TABLE public.email_queue ADD COLUMN sent_at TIMESTAMPTZ;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id UUID,
  status TEXT,
  error TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "email_logs_admin"
ON public.email_logs FOR SELECT USING (
  public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'owner')
);
