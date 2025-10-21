-- Phase 1: Double-Entry Accounting Foundation

-- Enums
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_type') THEN
    CREATE TYPE public.account_type AS ENUM ('asset','liability','equity','income','expense');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'contact_type') THEN
    CREATE TYPE public.contact_type AS ENUM ('customer','vendor','employee');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'invoice_status') THEN
    CREATE TYPE public.invoice_status AS ENUM ('draft','sent','paid','void');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'bill_status') THEN
    CREATE TYPE public.bill_status AS ENUM ('draft','approved','paid','void');
  END IF;
END $$;

-- Accounts (Chart of Accounts)
CREATE TABLE IF NOT EXISTS public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type public.account_type NOT NULL,
  parent_id UUID NULL REFERENCES public.accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, code)
);

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS "accounts_rw_company_or_admin"
ON public.accounts FOR ALL
USING (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
)
WITH CHECK (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
);

-- Contacts
CREATE TABLE IF NOT EXISTS public.contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type public.contact_type NOT NULL,
  email TEXT,
  tax_id TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS "contacts_rw_company_or_admin"
ON public.contacts FOR ALL
USING (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
)
WITH CHECK (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
);

-- Journal Entries
CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  memo TEXT,
  reference TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  needs_review BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS "journal_entries_rw_company_or_admin"
ON public.journal_entries FOR ALL
USING (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
)
WITH CHECK (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
);

-- Journal Lines (signed amounts: debit > 0, credit < 0)
CREATE TABLE IF NOT EXISTS public.journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(14,2) NOT NULL,
  description TEXT,
  contact_id UUID NULL REFERENCES public.contacts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;

-- RLS: join via parent journal company_id
CREATE POLICY IF NOT EXISTS "journal_lines_rw_company_or_admin"
ON public.journal_lines FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.journal_entries je
    WHERE je.id = journal_id AND (
      je.company_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'accountant')
    )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.journal_entries je
    WHERE je.id = journal_id AND (
      je.company_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'accountant')
    )
  )
);

-- Update timestamp triggers
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_accounts_updated ON public.accounts;
CREATE TRIGGER trg_accounts_updated
  BEFORE UPDATE ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_contacts_updated ON public.contacts;
CREATE TRIGGER trg_contacts_updated
  BEFORE UPDATE ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS trg_journal_entries_updated ON public.journal_entries;
CREATE TRIGGER trg_journal_entries_updated
  BEFORE UPDATE ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Double-entry enforcement
CREATE OR REPLACE FUNCTION public.check_journal_balanced(p_journal_id UUID)
RETURNS VOID AS $$
DECLARE
  v_sum NUMERIC(14,2);
  v_count INT;
BEGIN
  SELECT COALESCE(SUM(amount),0), COUNT(*)
  INTO v_sum, v_count
  FROM public.journal_lines
  WHERE journal_id = p_journal_id;

  IF v_count < 2 THEN
    RAISE EXCEPTION 'Journal % must have at least two lines' USING ERRCODE = '23514';
  END IF;

  IF ROUND(v_sum::numeric, 2) <> 0 THEN
    RAISE EXCEPTION 'Journal % is not balanced (sum = %)', p_journal_id, v_sum USING ERRCODE = '23514';
  END IF;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.enforce_balanced_journal()
RETURNS TRIGGER AS $$
DECLARE
  v_journal UUID;
BEGIN
  v_journal := COALESCE(NEW.journal_id, OLD.journal_id);
  PERFORM public.check_journal_balanced(v_journal);
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_journal_lines_enforce ON public.journal_lines;
CREATE TRIGGER trg_journal_lines_enforce
  AFTER INSERT OR UPDATE OR DELETE ON public.journal_lines
  FOR EACH ROW EXECUTE FUNCTION public.enforce_balanced_journal();

-- Minimal AR/AP tables
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
  date DATE NOT NULL,
  due_date DATE,
  status public.invoice_status NOT NULL DEFAULT 'draft',
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS "invoices_rw_company_or_admin"
ON public.invoices FOR ALL
USING (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
)
WITH CHECK (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
);

CREATE TABLE IF NOT EXISTS public.bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
  date DATE NOT NULL,
  due_date DATE,
  status public.bill_status NOT NULL DEFAULT 'draft',
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS "bills_rw_company_or_admin"
ON public.bills FOR ALL
USING (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
)
WITH CHECK (
  company_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'accountant')
);

-- Phase 2: Audit Logging (append-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  action_type TEXT NOT NULL,
  table_name TEXT NOT NULL,
  row_id TEXT,
  before_state JSONB,
  after_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Only admins/owners can read; nobody can modify
CREATE POLICY IF NOT EXISTS "audit_logs_read_admin"
ON public.audit_logs FOR SELECT
USING (
  public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'owner')
);

-- No insert/update/delete via RLS (only triggers)

CREATE OR REPLACE FUNCTION public.audit_trigger()
RETURNS TRIGGER AS $$
DECLARE
  v_user UUID;
  v_before JSONB;
  v_after JSONB;
  v_row_id TEXT;
BEGIN
  BEGIN
    v_user := auth.uid();
  EXCEPTION WHEN OTHERS THEN
    v_user := NULL;
  END;

  IF (TG_OP = 'INSERT') THEN
    v_after := to_jsonb(NEW);
    v_row_id := COALESCE((NEW).id::text, NULL);
  ELSIF (TG_OP = 'UPDATE') THEN
    v_before := to_jsonb(OLD);
    v_after := to_jsonb(NEW);
    v_row_id := COALESCE((NEW).id::text, (OLD).id::text);
  ELSIF (TG_OP = 'DELETE') THEN
    v_before := to_jsonb(OLD);
    v_row_id := COALESCE((OLD).id::text, NULL);
  END IF;

  INSERT INTO public.audit_logs(user_id, action_type, table_name, row_id, before_state, after_state)
  VALUES (v_user, TG_OP, TG_TABLE_NAME, v_row_id, v_before, v_after);
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Attach audit triggers to new tables
DO $$ BEGIN
  PERFORM 1 FROM pg_trigger WHERE tgname = 'trg_audit_accounts';
  IF NOT FOUND THEN
    CREATE TRIGGER trg_audit_accounts AFTER INSERT OR UPDATE OR DELETE ON public.accounts
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  PERFORM 1 FROM pg_trigger WHERE tgname = 'trg_audit_contacts';
  IF NOT FOUND THEN
    CREATE TRIGGER trg_audit_contacts AFTER INSERT OR UPDATE OR DELETE ON public.contacts
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  PERFORM 1 FROM pg_trigger WHERE tgname = 'trg_audit_journal_entries';
  IF NOT FOUND THEN
    CREATE TRIGGER trg_audit_journal_entries AFTER INSERT OR UPDATE OR DELETE ON public.journal_entries
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  PERFORM 1 FROM pg_trigger WHERE tgname = 'trg_audit_journal_lines';
  IF NOT FOUND THEN
    CREATE TRIGGER trg_audit_journal_lines AFTER INSERT OR UPDATE OR DELETE ON public.journal_lines
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  PERFORM 1 FROM pg_trigger WHERE tgname = 'trg_audit_invoices';
  IF NOT FOUND THEN
    CREATE TRIGGER trg_audit_invoices AFTER INSERT OR UPDATE OR DELETE ON public.invoices
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  PERFORM 1 FROM pg_trigger WHERE tgname = 'trg_audit_bills';
  IF NOT FOUND THEN
    CREATE TRIGGER trg_audit_bills AFTER INSERT OR UPDATE OR DELETE ON public.bills
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
END $$;

-- Phase 3: Reporting SQL functions
CREATE OR REPLACE FUNCTION public.fn_trial_balance(_company UUID, _start DATE, _end DATE)
RETURNS TABLE(
  account_id UUID,
  code TEXT,
  name TEXT,
  type public.account_type,
  debit NUMERIC(14,2),
  credit NUMERIC(14,2),
  net NUMERIC(14,2)
) AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.code, a.name, a.type,
         SUM(GREATEST(jl.amount,0)) AS debit,
         SUM(ABS(LEAST(jl.amount,0))) AS credit,
         SUM(jl.amount) AS net
  FROM public.accounts a
  LEFT JOIN public.journal_lines jl ON jl.account_id = a.id
  LEFT JOIN public.journal_entries je ON je.id = jl.journal_id
  WHERE a.company_id = _company
    AND je.date BETWEEN _start AND _end
  GROUP BY a.id, a.code, a.name, a.type
  ORDER BY a.code;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION public.fn_profit_and_loss(_company UUID, _start DATE, _end DATE)
RETURNS TABLE(
  account_id UUID,
  code TEXT,
  name TEXT,
  type public.account_type,
  amount NUMERIC(14,2)
) AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.code, a.name, a.type, SUM(jl.amount) as amount
  FROM public.accounts a
  LEFT JOIN public.journal_lines jl ON jl.account_id = a.id
  LEFT JOIN public.journal_entries je ON je.id = jl.journal_id
  WHERE a.company_id = _company
    AND a.type IN ('income','expense')
    AND je.date BETWEEN _start AND _end
  GROUP BY a.id, a.code, a.name, a.type
  ORDER BY a.type, a.code;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION public.fn_balance_sheet(_company UUID, _as_of DATE)
RETURNS TABLE(
  section TEXT,
  account_id UUID,
  code TEXT,
  name TEXT,
  amount NUMERIC(14,2)
) AS $$
BEGIN
  RETURN QUERY
  SELECT CASE a.type
           WHEN 'asset' THEN 'Assets'
           WHEN 'liability' THEN 'Liabilities'
           WHEN 'equity' THEN 'Equity'
         END as section,
         a.id, a.code, a.name, COALESCE(SUM(jl.amount),0) as amount
  FROM public.accounts a
  LEFT JOIN public.journal_lines jl ON jl.account_id = a.id
  LEFT JOIN public.journal_entries je ON je.id = jl.journal_id
  WHERE a.company_id = _company
    AND je.date <= _as_of
    AND a.type IN ('asset','liability','equity')
  GROUP BY a.id, a.code, a.name, a.type
  ORDER BY section, a.code;
END;
$$ LANGUAGE plpgsql STABLE;

-- Helper: optional seeding function (call manually)
CREATE OR REPLACE FUNCTION public.seed_default_accounts(_company UUID)
RETURNS VOID AS $$
BEGIN
  INSERT INTO public.accounts(company_id, code, name, type)
  VALUES
    (_company,'1000','Cash', 'asset'),
    (_company,'1100','Accounts Receivable', 'asset'),
    (_company,'2000','Accounts Payable', 'liability'),
    (_company,'3000','Owner Equity', 'equity'),
    (_company,'4000','Sales Revenue', 'income'),
    (_company,'5000','Office Supplies', 'expense')
  ON CONFLICT (company_id, code) DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
