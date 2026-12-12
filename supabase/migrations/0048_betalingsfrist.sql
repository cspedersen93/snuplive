-- Relived · betalingsfrist på 1 time i stedet for 3 dage.
-- Kør hele filen i Supabase → SQL Editor → New query → Run (efter 0047).
-- Filen kan køres flere gange uden fejl.
--
-- Et køb, der ikke er betalt, bliver annulleret, og varen kan sælges igen:
--   · købt i et show: 1 time efter, at showet er slut (hvert show har sin egen time),
--   · købt bagefter med Køb nu: 1 time efter købet,
--   · et bud, sælgeren har sagt ja til: 24 timer efter, at sælgeren sagde ja.
-- Før blev det kun gjort én gang i døgnet af det daglige job. Nu gør databasen det selv hvert 5. minut (pg_cron).

-- Hvornår købet senest skal betales. null: showet kører stadig, så fristen er ikke begyndt.
-- Samme regel som payDeadline i lib/pricing.ts.
create or replace function public.sale_pay_deadline(p_sale uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when exists (select 1 from public.offers o where o.sale_id = s.id) then s.created_at + interval '24 hours'
           when sh.status = 'live' then null
           when sh.ended_at is not null and sh.ended_at > s.created_at then sh.ended_at + interval '1 hour'
           else s.created_at + interval '1 hour'
         end
    from public.sales s
    join public.shows sh on sh.id = s.show_id
   where s.id = p_sale;
$$;
revoke execute on function public.sale_pay_deadline(uuid) from public, anon, authenticated;
grant  execute on function public.sale_pay_deadline(uuid) to service_role;

-- Annullerer køb, hvor fristen er gået, og sætter varerne til salg igen. Returnerer antallet.
-- Et køb, hvor køberen står i betalingen (en ordre startet inden for den sidste time), bliver stående.
create or replace function public.release_unpaid_sales()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_items uuid[];
begin
  with due as (
    select s.id, s.item_id
      from public.sales s
      left join public.orders o on o.id = s.order_id
     where s.status = 'reserved'
       and public.sale_pay_deadline(s.id) < now()
       and (o.id is null
            or o.status = 'cancelled'
            or (o.status = 'pending' and o.created_at < now() - interval '1 hour'))
       for update of s skip locked
  ), done as (
    update public.sales s set status = 'cancelled' from due where s.id = due.id returning due.item_id
  )
  select array_agg(item_id) into v_items from done;

  if v_items is null then
    return 0;
  end if;
  -- Varen kan købes igen. Er showet slut, kommer den til salg med Køb nu.
  update public.items i
     set status = 'unsold', sold_at = null, for_sale = true, listed_at = now()
   where i.id = any(v_items) and i.status = 'sold';
  return cardinality(v_items);
end;
$$;
revoke execute on function public.release_unpaid_sales() from public, anon, authenticated;
grant  execute on function public.release_unpaid_sales() to service_role;

-- Databasen kører oprydningen selv hvert 5. minut. Kan pg_cron ikke slås til her, sker der ingen fejl:
-- så kører oprydningen stadig, bare kun med det daglige job (slå pg_cron til under Database → Extensions, og kør filen igen).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'relived-ubetalte-koeb';
  perform cron.schedule('relived-ubetalte-koeb', '*/5 * * * *', 'select public.release_unpaid_sales()');
  raise notice 'Oprydningen kører nu hvert 5. minut.';
exception when others then
  raise notice 'pg_cron kunne ikke slås til (%). Oprydningen kører kun med det daglige job.', sqlerrm;
end;
$$;
