-- Add 'accountant' role to app_role enum (if not exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_enum e ON t.oid = e.enumtypid
    WHERE t.typname = 'app_role' AND e.enumlabel = 'accountant'
  ) THEN
    ALTER TYPE public.app_role ADD VALUE 'accountant';
  END IF;
END $$;

-- Storage policies tightening for receipts bucket: viewers cannot upload, accountants/admin/owner can
DO $$
BEGIN
  -- Drop existing insert policy if exists to replace
  IF EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Users can upload own receipts'
  ) THEN
    DROP POLICY "Users can upload own receipts" ON storage.objects;
  END IF;
END $$;

CREATE POLICY "Receipts: upload by accountant/admin/owner"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'receipts'
  AND (
    public.has_role(auth.uid(), 'owner')
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'accountant')
  )
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- View policy stays as-is for own objects; optionally allow viewer to view
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Users can view own receipts'
  ) THEN
    DROP POLICY "Users can view own receipts" ON storage.objects;
  END IF;
END $$;

CREATE POLICY "Receipts: view by team roles"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'receipts' AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Download policy is covered by SELECT. Delete policy tighten to admin/owner only
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Users can delete own receipts'
  ) THEN
    DROP POLICY "Users can delete own receipts" ON storage.objects;
  END IF;
END $$;

CREATE POLICY "Receipts: delete by admin/owner"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'receipts'
  AND (public.has_role(auth.uid(), 'owner') OR public.has_role(auth.uid(), 'admin'))
  AND auth.uid()::text = (storage.foldername(name))[1]
);
