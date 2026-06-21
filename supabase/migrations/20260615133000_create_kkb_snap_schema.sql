create extension if not exists pgcrypto;

create table if not exists public.tabs (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8)),
  merchant_name text not null default 'Untitled tab',
  receipt_date date,
  tax_cents integer not null default 0 check (tax_cents >= 0),
  service_charge_cents integer not null default 0 check (service_charge_cents >= 0),
  tip_cents integer not null default 0 check (tip_cents >= 0),
  status text not null default 'draft' check (status in ('draft', 'open', 'settled')),
  created_by_user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  tab_id uuid not null references public.tabs(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  display_name text not null,
  role text not null default 'guest' check (role in ('host', 'guest')),
  avatar_color text not null default '#0f766e',
  joined_at timestamptz not null default now(),
  unique (tab_id, user_id)
);

create table if not exists public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  tab_id uuid not null references public.tabs(id) on delete cascade,
  name text not null,
  quantity numeric not null default 1 check (quantity >= 0),
  unit_price_cents integer not null default 0 check (unit_price_cents >= 0),
  total_price_cents integer not null default 0 check (total_price_cents >= 0),
  sort_order integer not null default 0,
  confidence numeric check (confidence is null or (confidence >= 0 and confidence <= 1)),
  source text not null default 'manual' check (source in ('ocr', 'manual', 'sample')),
  created_at timestamptz not null default now()
);

create table if not exists public.item_claims (
  id uuid primary key default gen_random_uuid(),
  tab_id uuid not null references public.tabs(id) on delete cascade,
  item_id uuid not null references public.receipt_items(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (item_id, participant_id)
);

create table if not exists public.payment_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  provider text not null default 'gcash' check (provider in ('gcash', 'maya', 'qrph', 'other')),
  display_name text not null,
  account_hint text,
  payment_uri text,
  qr_image_url text,
  is_default boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  tab_id uuid not null references public.tabs(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  amount_cents integer not null default 0 check (amount_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid')),
  marked_paid_by uuid references public.participants(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tab_id, participant_id)
);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_tabs_updated_at on public.tabs;
create trigger touch_tabs_updated_at
before update on public.tabs
for each row execute function public.touch_updated_at();

drop trigger if exists touch_payment_profiles_updated_at on public.payment_profiles;
create trigger touch_payment_profiles_updated_at
before update on public.payment_profiles
for each row execute function public.touch_updated_at();

drop trigger if exists touch_payment_requests_updated_at on public.payment_requests;
create trigger touch_payment_requests_updated_at
before update on public.payment_requests
for each row execute function public.touch_updated_at();

create or replace function public.is_tab_member(target_tab_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.participants
    where tab_id = target_tab_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_tab_host(target_tab_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tabs
    where id = target_tab_id
      and created_by_user_id = auth.uid()
  );
$$;

create or replace function public.join_tab_by_code(target_invite_code text, participant_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  target_tab_id uuid;
begin
  select id into target_tab_id
  from public.tabs
  where invite_code = upper(trim(target_invite_code))
    and status = 'open';

  if target_tab_id is null then
    raise exception 'Tab not found';
  end if;

  insert into public.participants (tab_id, user_id, display_name, role)
  values (target_tab_id, auth.uid(), coalesce(nullif(trim(participant_name), ''), 'Guest'), 'guest')
  on conflict (tab_id, user_id)
  do update set display_name = excluded.display_name
  returning tab_id into target_tab_id;

  return target_tab_id;
end;
$$;

alter table public.tabs enable row level security;
alter table public.participants enable row level security;
alter table public.receipt_items enable row level security;
alter table public.item_claims enable row level security;
alter table public.payment_profiles enable row level security;
alter table public.payment_requests enable row level security;

create policy "members can read tabs" on public.tabs
for select using (public.is_tab_member(id) or created_by_user_id = auth.uid());

create policy "authenticated users can create tabs" on public.tabs
for insert to authenticated with check (created_by_user_id = auth.uid());

create policy "hosts can update tabs" on public.tabs
for update using (created_by_user_id = auth.uid()) with check (created_by_user_id = auth.uid());

create policy "members can read participants" on public.participants
for select using (public.is_tab_member(tab_id) or user_id = auth.uid());

create policy "hosts can create their membership" on public.participants
for insert to authenticated
with check (
  user_id = auth.uid()
  and role = 'host'
  and exists (
    select 1
    from public.tabs
    where tabs.id = participants.tab_id
      and tabs.created_by_user_id = auth.uid()
  )
);

create policy "participants can update themselves" on public.participants
for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "members can read receipt items" on public.receipt_items
for select using (public.is_tab_member(tab_id));

create policy "hosts can write receipt items" on public.receipt_items
for all using (public.is_tab_host(tab_id)) with check (public.is_tab_host(tab_id));

create policy "members can read claims" on public.item_claims
for select using (public.is_tab_member(tab_id));

create policy "participants can claim their items" on public.item_claims
for insert to authenticated
with check (
  public.is_tab_member(tab_id)
  and exists (
    select 1 from public.participants
    where id = participant_id and user_id = auth.uid() and tab_id = item_claims.tab_id
  )
);

create policy "participants can unclaim their items" on public.item_claims
for delete using (
  exists (
    select 1 from public.participants
    where id = participant_id and user_id = auth.uid() and tab_id = item_claims.tab_id
  )
);

create policy "users manage payment profiles" on public.payment_profiles
for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "members can read host payment profiles" on public.payment_profiles
for select using (
  user_id = auth.uid()
  or exists (
    select 1
    from public.tabs
    where tabs.created_by_user_id = payment_profiles.user_id
      and public.is_tab_member(tabs.id)
  )
);

create policy "members can read payment requests" on public.payment_requests
for select using (public.is_tab_member(tab_id));

create policy "hosts can create payment requests" on public.payment_requests
for insert to authenticated with check (public.is_tab_host(tab_id));

create policy "hosts can update payment requests" on public.payment_requests
for update using (public.is_tab_host(tab_id)) with check (public.is_tab_host(tab_id));

grant execute on function public.join_tab_by_code(text, text) to authenticated;

alter publication supabase_realtime add table public.tabs;
alter publication supabase_realtime add table public.participants;
alter publication supabase_realtime add table public.receipt_items;
alter publication supabase_realtime add table public.item_claims;
alter publication supabase_realtime add table public.payment_requests;
