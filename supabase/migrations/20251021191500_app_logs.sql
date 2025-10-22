-- app_logs table for centralized logging
create table if not exists public.app_logs (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('info','error')),
  message text not null,
  context jsonb,
  user_id uuid,
  route text,
  timestamp timestamptz not null default now()
);

alter table public.app_logs enable row level security;

-- RLS: only admins/owners can read
create policy "app_logs_admin_read" on public.app_logs
  for select using (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role in ('admin','owner')
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and lower(p.email) = 'henokasenay100@gmail.com'
    )
  );

-- Optional: allow inserts by service role only (done implicitly by using service key); deny others
create policy "app_logs_no_insert_user" on public.app_logs for insert with check (false);
