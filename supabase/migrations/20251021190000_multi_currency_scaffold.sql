-- Multi-currency scaffold
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='accounts' AND column_name='currency_code') THEN
    ALTER TABLE public.accounts ADD COLUMN currency_code TEXT DEFAULT 'USD';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='contacts' AND column_name='currency_code') THEN
    ALTER TABLE public.contacts ADD COLUMN currency_code TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='journal_lines' AND column_name='currency_code') THEN
    ALTER TABLE public.journal_lines ADD COLUMN currency_code TEXT;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL,
  base_currency TEXT NOT NULL,
  target_currency TEXT NOT NULL,
  rate NUMERIC(18,8) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(date, base_currency, target_currency)
);

ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS "exchange_rates_read"
ON public.exchange_rates FOR SELECT USING (true);
