-- Supabase SQL Editor'de bir kez çalıştırın. Service Role anahtarını sadece Render Environment'da saklayın.
create table if not exists public.ky_records (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists ky_records_updated_at_idx on public.ky_records(updated_at desc);
alter table public.ky_records enable row level security;
-- İstemciye anon erişimi vermeyin. Backend yalnızca service_role anahtarıyla erişir.
create or replace function public.ky_touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists ky_records_touch on public.ky_records;
create trigger ky_records_touch before update on public.ky_records for each row execute function public.ky_touch_updated_at();
