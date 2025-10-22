-- AR/AP/Payments/Bank/Reconciliation/Attachments Migration

-- Invoices & Line Items
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
  date DATE NOT NULL,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'draft',
  total NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency_code TEXT DEFAULT 'USD',
  journal_id UUID NULL REFERENCES public.journal_entries(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  description TEXT,
  qty NUMERIC(14,3) NOT NULL DEFAULT 1,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT
);

-- Maintain invoice total = sum(lines)
CREATE OR REPLACE FUNCTION public.update_invoice_total()
RETURNS TRIGGER AS $$
DECLARE v_total NUMERIC(14,2);
BEGIN
  SELECT COALESCE(SUM(qty*unit_price),0) INTO v_total FROM public.invoice_line_items WHERE invoice_id = COALESCE(NEW.invoice_id, OLD.invoice_id);
  UPDATE public.invoices SET total = v_total, updated_at = now() WHERE id = COALESCE(NEW.invoice_id, OLD.invoice_id);
  RETURN COALESCE(NEW, OLD);
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_invoice_lines_total_iud ON public.invoice_line_items;
CREATE TRIGGER trg_invoice_lines_total_iud
AFTER INSERT OR UPDATE OR DELETE ON public.invoice_line_items
FOR EACH ROW EXECUTE FUNCTION public.update_invoice_total();

-- Bills & Line Items
CREATE TABLE IF NOT EXISTS public.bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
  date DATE NOT NULL,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'draft',
  total NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency_code TEXT DEFAULT 'USD',
  journal_id UUID NULL REFERENCES public.journal_entries(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bill_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
  description TEXT,
  qty NUMERIC(14,3) NOT NULL DEFAULT 1,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT
);

CREATE OR REPLACE FUNCTION public.update_bill_total()
RETURNS TRIGGER AS $$
DECLARE v_total NUMERIC(14,2);
BEGIN
  SELECT COALESCE(SUM(qty*unit_price),0) INTO v_total FROM public.bill_line_items WHERE bill_id = COALESCE(NEW.bill_id, OLD.bill_id);
  UPDATE public.bills SET total = v_total, updated_at = now() WHERE id = COALESCE(NEW.bill_id, OLD.bill_id);
  RETURN COALESCE(NEW, OLD);
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_bill_lines_total_iud ON public.bill_line_items;
CREATE TRIGGER trg_bill_lines_total_iud
AFTER INSERT OR UPDATE OR DELETE ON public.bill_line_items
FOR EACH ROW EXECUTE FUNCTION public.update_bill_total();

-- Payments
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
  date DATE NOT NULL,
  method TEXT,
  amount NUMERIC(14,2) NOT NULL,
  currency_code TEXT DEFAULT 'USD',
  journal_id UUID NULL REFERENCES public.journal_entries(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Payment applications (invoice/bill)
CREATE TABLE IF NOT EXISTS public.payment_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  invoice_id UUID NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  bill_id UUID NULL REFERENCES public.bills(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL,
  CHECK ((invoice_id IS NOT NULL) <> (bill_id IS NOT NULL))
);

-- Bank Transactions
CREATE TABLE IF NOT EXISTS public.bank_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  bank_account_id UUID NULL,
  date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  vendor TEXT,
  description TEXT,
  matched_journal_id UUID NULL REFERENCES public.journal_entries(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Attachments
CREATE TABLE IF NOT EXISTS public.attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  linked_table TEXT NOT NULL,
  linked_id UUID NOT NULL,
  uploaded_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS enable
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;

-- Company policies (owner/admin/accountant)
CREATE POLICY IF NOT EXISTS "invoices_rw_company" ON public.invoices FOR ALL USING (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')) WITH CHECK (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant'));
CREATE POLICY IF NOT EXISTS "invoice_lines_rw_company" ON public.invoice_line_items FOR ALL USING (EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND (i.company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')))) WITH CHECK (EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND (i.company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant'))));

CREATE POLICY IF NOT EXISTS "bills_rw_company" ON public.bills FOR ALL USING (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')) WITH CHECK (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant'));
CREATE POLICY IF NOT EXISTS "bill_lines_rw_company" ON public.bill_line_items FOR ALL USING (EXISTS (SELECT 1 FROM public.bills b WHERE b.id = bill_id AND (b.company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')))) WITH CHECK (EXISTS (SELECT 1 FROM public.bills b WHERE b.id = bill_id AND (b.company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant'))));

CREATE POLICY IF NOT EXISTS "payments_rw_company" ON public.payments FOR ALL USING (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')) WITH CHECK (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant'));
CREATE POLICY IF NOT EXISTS "payment_app_rw_company" ON public.payment_applications FOR ALL USING (EXISTS (SELECT 1 FROM public.payments p WHERE p.id = payment_id AND (p.company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')))) WITH CHECK (EXISTS (SELECT 1 FROM public.payments p WHERE p.id = payment_id AND (p.company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant'))));

CREATE POLICY IF NOT EXISTS "bank_tx_rw_company" ON public.bank_transactions FOR ALL USING (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')) WITH CHECK (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant'));

CREATE POLICY IF NOT EXISTS "attachments_rw_company" ON public.attachments FOR ALL USING (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant')) WITH CHECK (company_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'accountant'));

-- Aging views/functions (AR)
CREATE OR REPLACE VIEW public.v_ar_aging AS
SELECT i.company_id,
       i.id as invoice_id,
       i.contact_id,
       i.date,
       i.due_date,
       i.total,
       COALESCE((SELECT SUM(pa.amount) FROM public.payment_applications pa WHERE pa.invoice_id = i.id),0) AS paid,
       (i.total - COALESCE((SELECT SUM(pa.amount) FROM public.payment_applications pa WHERE pa.invoice_id = i.id),0)) AS balance,
       CASE
         WHEN i.due_date < now()::date - INTERVAL '90 days' THEN '90+'
         WHEN i.due_date < now()::date - INTERVAL '60 days' THEN '60-89'
         WHEN i.due_date < now()::date - INTERVAL '30 days' THEN '30-59'
         WHEN i.due_date < now()::date THEN '1-29'
         ELSE 'current'
       END AS bucket
FROM public.invoices i;

-- Aging views/functions (AP)
CREATE OR REPLACE VIEW public.v_ap_aging AS
SELECT b.company_id,
       b.id as bill_id,
       b.contact_id,
       b.date,
       b.due_date,
       b.total,
       COALESCE((SELECT SUM(pa.amount) FROM public.payment_applications pa WHERE pa.bill_id = b.id),0) AS paid,
       (b.total - COALESCE((SELECT SUM(pa.amount) FROM public.payment_applications pa WHERE pa.bill_id = b.id),0)) AS balance,
       CASE
         WHEN b.due_date < now()::date - INTERVAL '90 days' THEN '90+'
         WHEN b.due_date < now()::date - INTERVAL '60 days' THEN '60-89'
         WHEN b.due_date < now()::date - INTERVAL '30 days' THEN '30-59'
         WHEN b.due_date < now()::date THEN '1-29'
         ELSE 'current'
       END AS bucket
FROM public.bills b;

-- Audit triggers for new tables
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_invoices2') THEN
    CREATE TRIGGER trg_audit_invoices2 AFTER INSERT OR UPDATE OR DELETE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_invoice_lines') THEN
    CREATE TRIGGER trg_audit_invoice_lines AFTER INSERT OR UPDATE OR DELETE ON public.invoice_line_items FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_bills2') THEN
    CREATE TRIGGER trg_audit_bills2 AFTER INSERT OR UPDATE OR DELETE ON public.bills FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_bill_lines') THEN
    CREATE TRIGGER trg_audit_bill_lines AFTER INSERT OR UPDATE OR DELETE ON public.bill_line_items FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_payments') THEN
    CREATE TRIGGER trg_audit_payments AFTER INSERT OR UPDATE OR DELETE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_payment_apps') THEN
    CREATE TRIGGER trg_audit_payment_apps AFTER INSERT OR UPDATE OR DELETE ON public.payment_applications FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_bank_tx') THEN
    CREATE TRIGGER trg_audit_bank_tx AFTER INSERT OR UPDATE OR DELETE ON public.bank_transactions FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_attachments') THEN
    CREATE TRIGGER trg_audit_attachments AFTER INSERT OR UPDATE OR DELETE ON public.attachments FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
  END IF;
END $$;
