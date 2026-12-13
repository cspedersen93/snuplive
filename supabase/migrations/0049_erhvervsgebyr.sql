-- 0049: Gebyr for virksomheder (besluttet 13. december 2026).
--
-- Fra 1. februar 2027 betaler en sælger, der sælger som virksomhed, 3 % af varernes pris (uden moms, 25 % moms lægges
-- oveni) plus den del af Stripes gebyr for betalingen, der svarer til varernes pris (det beløb er med moms).
-- Private sælgere betaler aldrig noget for at sælge. Virksomheder, der var oprettet som sælger med
-- Virksomhed og CVR-nummer senest 31. januar 2027, betaler heller ikke ("gratis for livstid", vilkårene punkt 8).
--
-- 1. profiles.business_since: hvornår sælgeren blev virksomhed med det CVR-nummer, den har nu. Skifter CVR-nummeret,
--    starter datoen forfra, fordi løftet følger CVR-nummeret.
-- 2. orders.seller_fee_pct: sættes af databasen i det øjeblik, ordren bliver betalt. Så kan en sælger ikke slippe ved
--    at skifte til privat bagefter, og en privat sælgers ordre får aldrig et gebyr. null = intet gebyr.
-- 3. orders.seller_commission_ore (de 3 %, uden moms), seller_stripe_fee_ore (Stripes gebyr, med moms) og
--    seller_fee_vat_ore (momsen af begge dele): beløbene i øre, som blev trukket ved udbetalingen. Til opgørelsen.
--
-- Koden virker også, før filen er kørt: uden kolonnerne trækkes der intet gebyr.

alter table public.profiles add column if not exists business_since     timestamptz;
alter table public.profiles add column if not exists business_since_cvr text;

-- Virksomheder, der findes i dag, er med fra den dag, de sagde ja til vilkårene for sælgere.
update public.profiles
   set business_since = coalesce(seller_terms_at, now()),
       business_since_cvr = business_cvr
 where seller_type = 'business' and business_since is null;

alter table public.orders add column if not exists seller_fee_pct        numeric(5,2);
alter table public.orders add column if not exists seller_commission_ore integer;
alter table public.orders add column if not exists seller_stripe_fee_ore integer;
alter table public.orders add column if not exists seller_fee_vat_ore    integer;
alter table public.orders drop constraint if exists orders_seller_fee_check;
alter table public.orders add constraint orders_seller_fee_check check (
  (seller_fee_pct is null or (seller_fee_pct > 0 and seller_fee_pct <= 50))
  and (seller_commission_ore is null or seller_commission_ore >= 0)
  and (seller_stripe_fee_ore is null or seller_stripe_fee_ore >= 0)
  and (seller_fee_vat_ore is null or seller_fee_vat_ore >= 0)
);

-- Gebyret i procent for et salg hos denne sælger, betalt på dette tidspunkt. null = intet gebyr.
-- Samme regel som sellerFeePct i lib/sellerFee.ts.
create or replace function public.seller_fee_pct(p_seller uuid, p_at timestamptz)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    -- Gebyret gælder først fra 1. februar 2027 (dansk tid).
    when p_at < timestamptz '2027-02-01 00:00 Europe/Copenhagen' then null
    -- Private sælger altid gratis.
    when p.seller_type is distinct from 'business' then null
    -- Virksomheder, der var med senest 31. januar 2027, sælger gratis for livstid.
    when coalesce(p.business_since, p.seller_terms_at) < timestamptz '2027-02-01 00:00 Europe/Copenhagen' then null
    else 3
  end
  from public.profiles p
  where p.id = p_seller;
$$;
revoke execute on function public.seller_fee_pct(uuid, timestamptz) from public, anon, authenticated;
grant  execute on function public.seller_fee_pct(uuid, timestamptz) to service_role;

-- Når en ordre bliver betalt, låses gebyret fast på ordren.
create or replace function public.orders_set_seller_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.seller_fee_pct := public.seller_fee_pct(new.seller_id, coalesce(new.paid_at, now()));
  return new;
end;
$$;
revoke execute on function public.orders_set_seller_fee() from public, anon, authenticated;

drop trigger if exists orders_seller_fee on public.orders;
create trigger orders_seller_fee
  before update of status on public.orders
  for each row
  when (new.status = 'paid' and old.status is distinct from 'paid')
  execute function public.orders_set_seller_fee();

-- Som i 0042, men datoen for, hvornår sælgeren blev virksomhed, gemmes sammen med CVR-nummeret.
create or replace function public.become_seller(p_type text, p_business_name text default null, p_cvr text default null)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_name text := nullif(btrim(coalesce(p_business_name, '')), '');
  v_cvr  text := nullif(regexp_replace(coalesce(p_cvr, ''), '[^0-9]', '', 'g'), '');
  v_prof public.profiles;
begin
  if v_uid is null then
    raise exception 'Log ind først';
  end if;
  if exists (select 1 from public.seller_closures c where c.user_id = v_uid) then
    raise exception 'Relived har lukket din sælgerprofil. Skriv til kontakt@relived.dk, hvis du mener, det er en fejl.';
  end if;
  if p_type not in ('private', 'business') then
    raise exception 'Vælg, om du sælger som privatperson eller virksomhed';
  end if;
  if p_type = 'business' and (v_name is null or v_cvr is null or v_cvr !~ '^[0-9]{8}$') then
    raise exception 'Skriv firmanavn og et CVR-nummer på 8 cifre';
  end if;
  update public.profiles
     set is_seller = true,
         seller_type = p_type,
         business_name = case when p_type = 'business' then v_name end,
         business_cvr = case when p_type = 'business' then v_cvr end,
         seller_terms_at = coalesce(seller_terms_at, now()),
         -- Samme CVR-nummer som før: datoen står. Nyt CVR-nummer: datoen starter forfra.
         business_since = case
           when p_type <> 'business' then business_since
           when business_since is not null and business_since_cvr is not distinct from v_cvr then business_since
           else now()
         end,
         business_since_cvr = case when p_type = 'business' then v_cvr else business_since_cvr end
   where id = v_uid
  returning * into v_prof;
  return v_prof;
end;
$$;
revoke execute on function public.become_seller(text, text, text) from public, anon;
grant  execute on function public.become_seller(text, text, text) to authenticated;
