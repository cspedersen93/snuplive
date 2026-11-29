-- 0046: loft over ubetalte køb, og solgte varer kan ikke slettes.

-- ── 1. Loft over ubetalte køb ──
-- En køber kan højst have 10 køb, der venter på betaling. Så kan én bruger ikke reservere alle varer på siden i tre dage.
-- Loftet gælder, når køberen selv køber (Køb nu og køb i et show) eller selv byder. Et budsalg, køberen allerede har budt
-- på, og et bud, sælgeren siger ja til, bliver aldrig stoppet her: de handler skal kunne afsluttes.
create or replace function public.unpaid_limit() returns int language sql immutable set search_path = '' as $$ select 10 $$;

create or replace function public.unpaid_count(p_user uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.sales s where s.buyer_id = p_user and s.status = 'reserved';
$$;
revoke execute on function public.unpaid_count(uuid) from public, anon, authenticated;

create or replace function public.sales_guard_unpaid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from 'reserved' or (select auth.uid()) is distinct from new.buyer_id then
    return new;
  end if;
  if exists (select 1 from public.bids b where b.item_id = new.item_id and b.bidder_id = new.buyer_id) then
    return new; -- et budsalg, køberen har vundet
  end if;
  if public.unpaid_count(new.buyer_id) >= public.unpaid_limit() then
    raise exception 'Du har % køb, der venter på betaling. Betal dem under Mine køb, før du køber mere.', public.unpaid_limit();
  end if;
  return new;
end;
$$;
revoke execute on function public.sales_guard_unpaid() from public, anon, authenticated;
drop trigger if exists sales_guard_unpaid on public.sales;
create trigger sales_guard_unpaid before insert on public.sales for each row execute function public.sales_guard_unpaid();

create or replace function public.bids_guard_unpaid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- bids har bidder_id, max_bids har user_id.
  v_user uuid := coalesce(to_jsonb(new) ->> 'bidder_id', to_jsonb(new) ->> 'user_id')::uuid;
begin
  -- Kun den, der selv byder lige nu. Automatiske bud for andre (maks-bud) bliver ikke stoppet.
  if (select auth.uid()) is distinct from v_user then
    return new;
  end if;
  if public.unpaid_count(v_user) >= public.unpaid_limit() then
    raise exception 'Du har % køb, der venter på betaling. Betal dem under Mine køb, før du byder.', public.unpaid_limit();
  end if;
  return new;
end;
$$;
revoke execute on function public.bids_guard_unpaid() from public, anon, authenticated;
drop trigger if exists bids_guard_unpaid on public.bids;
create trigger bids_guard_unpaid before insert on public.bids for each row execute function public.bids_guard_unpaid();
drop trigger if exists max_bids_guard_unpaid on public.max_bids;
create trigger max_bids_guard_unpaid before insert on public.max_bids for each row execute function public.bids_guard_unpaid();

-- ── 2. En vare, der har været solgt, kan ikke slettes af sælgeren ──
-- Ellers forsvinder varelinjen fra ordren (også efter en refusion), og ordrer skal gemmes i fem år.
-- Sælgeren kan i stedet tage varen af salg. Relived selv (SQL Editor og serveren) kan stadig slette.
create or replace function public.items_guard_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Kun brugere bliver stoppet. Sælgeren kan se sine egne salg, så tjekket virker med sælgerens egne rettigheder.
  if current_user not in ('authenticated', 'anon') then
    return old;
  end if;
  if exists (select 1 from public.sales s where s.item_id = old.id) then
    raise exception 'Varen har været solgt og kan ikke slettes, fordi den står på en ordre. Tag den af salg i stedet.';
  end if;
  return old;
end;
$$;
revoke execute on function public.items_guard_delete() from public, anon, authenticated;
drop trigger if exists items_guard_delete on public.items;
create trigger items_guard_delete before delete on public.items for each row execute function public.items_guard_delete();

notify pgrst, 'reload schema';
