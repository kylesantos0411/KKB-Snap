create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists touch_profiles_updated_at on public.profiles;
create trigger touch_profiles_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

create policy "users read own profile" on public.profiles
for select using (user_id = auth.uid());

create policy "users create own profile" on public.profiles
for insert to authenticated with check (user_id = auth.uid());

create policy "users update own profile" on public.profiles
for update using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.tabs drop constraint if exists tabs_status_check;
alter table public.tabs
  add constraint tabs_status_check check (status in ('draft', 'open', 'locked', 'settled'));

alter table public.payment_requests drop constraint if exists payment_requests_status_check;
alter table public.payment_requests
  add constraint payment_requests_status_check check (status in ('pending', 'sent', 'paid'));
alter table public.payment_requests add column if not exists sent_at timestamptz;

drop policy if exists "authenticated users can create tabs" on public.tabs;
create policy "permanent users can create tabs" on public.tabs
for insert to authenticated
with check (
  created_by_user_id = auth.uid()
  and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
);

create or replace function public.preview_tab_by_code(target_invite_code text)
returns table (
  tab_id uuid,
  invite_code text,
  merchant_name text,
  host_name text,
  participant_count bigint,
  status text
)
language sql
security definer
set search_path = public
as $$
  select
    tabs.id,
    tabs.invite_code,
    tabs.merchant_name,
    coalesce(host.display_name, 'Host'),
    count(participants.id),
    tabs.status
  from public.tabs
  left join public.participants host
    on host.tab_id = tabs.id and host.role = 'host'
  left join public.participants
    on participants.tab_id = tabs.id
  where tabs.invite_code = upper(trim(target_invite_code))
    and tabs.status <> 'draft'
  group by tabs.id, host.display_name;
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
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select id into target_tab_id
  from public.tabs
  where invite_code = upper(trim(target_invite_code))
    and status = 'open';

  if target_tab_id is null then
    raise exception 'Open tab not found';
  end if;

  insert into public.participants (tab_id, user_id, display_name, role)
  values (
    target_tab_id,
    auth.uid(),
    coalesce(nullif(trim(participant_name), ''), 'Guest'),
    case when public.is_tab_host(target_tab_id) then 'host' else 'guest' end
  )
  on conflict (tab_id, user_id)
  do update set display_name = excluded.display_name
  returning tab_id into target_tab_id;

  return target_tab_id;
end;
$$;

create or replace function public.finalize_tab(target_tab_id uuid, payment_amounts jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  expected_total integer;
  supplied_total integer;
  unclaimed_count integer;
begin
  if not public.is_tab_host(target_tab_id) then
    raise exception 'Host access required';
  end if;

  if not exists (
    select 1 from public.tabs where id = target_tab_id and status = 'open'
  ) then
    raise exception 'Tab is not open';
  end if;

  select count(*) into unclaimed_count
  from public.receipt_items items
  where items.tab_id = target_tab_id
    and items.total_price_cents > 0
    and not exists (
      select 1 from public.item_claims claims where claims.item_id = items.id
    );

  if unclaimed_count > 0 then
    raise exception 'Every priced item must be claimed';
  end if;

  select
    coalesce(sum(items.total_price_cents), 0)
    + tabs.tax_cents
    + tabs.service_charge_cents
    + tabs.tip_cents
  into expected_total
  from public.tabs tabs
  left join public.receipt_items items on items.tab_id = tabs.id
  where tabs.id = target_tab_id
  group by tabs.id;

  select coalesce(sum((entry ->> 'amount_cents')::integer), 0)
  into supplied_total
  from jsonb_array_elements(payment_amounts) entry;

  if supplied_total <> expected_total then
    raise exception 'Payment totals do not reconcile';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(payment_amounts) entry
    left join public.participants participant
      on participant.id = (entry ->> 'participant_id')::uuid
      and participant.tab_id = target_tab_id
    where participant.id is null
  ) then
    raise exception 'Invalid participant';
  end if;

  delete from public.payment_requests where tab_id = target_tab_id;

  insert into public.payment_requests (tab_id, participant_id, amount_cents, status)
  select
    target_tab_id,
    (entry ->> 'participant_id')::uuid,
    (entry ->> 'amount_cents')::integer,
    'pending'
  from jsonb_array_elements(payment_amounts) entry
  join public.participants participant
    on participant.id = (entry ->> 'participant_id')::uuid
    and participant.tab_id = target_tab_id
  where (entry ->> 'amount_cents')::integer > 0
    and participant.role <> 'host';

  update public.tabs
  set status = case
    when exists (select 1 from public.payment_requests where tab_id = target_tab_id)
      then 'locked'
    else 'settled'
  end
  where id = target_tab_id;
end;
$$;

create or replace function public.reopen_tab(target_tab_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_tab_host(target_tab_id) then
    raise exception 'Host access required';
  end if;

  if exists (
    select 1 from public.payment_requests
    where tab_id = target_tab_id and status <> 'pending'
  ) then
    raise exception 'A sent payment prevents reopening';
  end if;

  delete from public.payment_requests where tab_id = target_tab_id;
  update public.tabs set status = 'open' where id = target_tab_id and status = 'locked';
end;
$$;

create or replace function public.mark_payment_sent(target_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.payment_requests request
  set status = 'sent', sent_at = now()
  where request.id = target_request_id
    and request.status = 'pending'
    and exists (
      select 1 from public.participants participant
      where participant.id = request.participant_id
        and participant.user_id = auth.uid()
    );

  if not found then
    raise exception 'Payment request cannot be marked sent';
  end if;
end;
$$;

create or replace function public.confirm_payment_received(target_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_tab_id uuid;
  host_participant_id uuid;
begin
  select request.tab_id into target_tab_id
  from public.payment_requests request
  where request.id = target_request_id;

  if not public.is_tab_host(target_tab_id) then
    raise exception 'Host access required';
  end if;

  select id into host_participant_id
  from public.participants
  where tab_id = target_tab_id and role = 'host'
  limit 1;

  update public.payment_requests
  set
    status = 'paid',
    paid_at = now(),
    marked_paid_by = host_participant_id
  where id = target_request_id and status = 'sent';

  if not found then
    raise exception 'Only sent payments can be confirmed';
  end if;

  if not exists (
    select 1 from public.payment_requests
    where tab_id = target_tab_id and status <> 'paid'
  ) then
    update public.tabs set status = 'settled' where id = target_tab_id;
  end if;
end;
$$;

grant execute on function public.preview_tab_by_code(text) to anon, authenticated;
grant execute on function public.join_tab_by_code(text, text) to authenticated;
grant execute on function public.finalize_tab(uuid, jsonb) to authenticated;
grant execute on function public.reopen_tab(uuid) to authenticated;
grant execute on function public.mark_payment_sent(uuid) to authenticated;
grant execute on function public.confirm_payment_received(uuid) to authenticated;

insert into storage.buckets (id, name, public)
values ('wallet-qrs', 'wallet-qrs', false)
on conflict (id) do update set public = false;

create policy "users upload own wallet qr" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'wallet-qrs'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "users update own wallet qr" on storage.objects
for update to authenticated
using (
  bucket_id = 'wallet-qrs'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'wallet-qrs'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "tab members read host wallet qr" on storage.objects
for select to authenticated
using (
  bucket_id = 'wallet-qrs'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1
      from public.tabs
      where tabs.created_by_user_id::text = (storage.foldername(name))[1]
        and public.is_tab_member(tabs.id)
    )
  )
);
