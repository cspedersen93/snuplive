-- 0049: Backoffice kan slette et medlem (Medlemmer → medlemmet → Slet bruger).
--
-- To veje, og funktionen vælger selv:
--   delete     Medlemmet har ingen ordrer. Serveren sletter derefter login-kontoen, og profil, shows, varer, chat-navn,
--              følgere osv. forsvinder med (on delete cascade).
--   anonymise  Medlemmet har ordrer. Ordrer skal gemmes i fem år, så de bliver stående. Profilen får et tilfældigt navn
--              ("slettet.xxxxxxxx"), og navn, område, billeder, tekst, afsenderadresse, følgere, påmindelser, opslag,
--              shows og varer uden salg fjernes. Serveren skifter derefter login-mailen ud og spærrer kontoen.
--
-- Funktionen nægter, så længe noget er i gang: en ordre, der er betalt eller sendt, men ikke afsluttet, en åben sag,
-- et køb, der venter på betaling, gæld til Relived, der ikke er betalt, eller et show, der er live.
-- Kun serveren (service_role) kan kalde den.

-- Hvad står i vejen, og hvad sker der? Bruges af Backoffice, før knappen vises, og af selve sletningen.
create or replace function public.admin_member_delete_check(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'found', exists (select 1 from public.profiles p where p.id = p_id),
    -- Ordrer, der skal gemmes (alt andet end en betaling, der aldrig blev gennemført).
    -- Også ordrer i medlemmets egne shows, hvor en gæst har solgt.
    'orders', (select count(*) from public.orders o where o.status <> 'pending'
                 and (p_id in (o.buyer_id, o.seller_id) or exists (select 1 from public.shows sh where sh.id = o.show_id and sh.seller_id = p_id))),
    'open_orders', (select count(*) from public.orders o where p_id in (o.buyer_id, o.seller_id)
                      and (o.status in ('paid', 'shipped') or o.issue_open or o.transfer_status in ('pending', 'failed'))),
    -- En betaling, der blev startet inden for det sidste døgn, kan stadig gå igennem.
    'paying', (select count(*) from public.orders o where p_id in (o.buyer_id, o.seller_id) and o.status = 'pending'
                 and o.created_at > now() - interval '1 day'),
    'open_issues', (select count(*) from public.order_issues i join public.orders o on o.id = i.order_id
                      where i.status = 'open' and p_id in (o.buyer_id, o.seller_id)),
    'unpaid', (select count(*) from public.sales s where p_id in (s.buyer_id, s.seller_id) and s.status = 'reserved'),
    'debt', (select coalesce(sum(d.amount), 0) - coalesce((select sum(pm.amount) from public.seller_debt_payments pm
                      join public.seller_debts d2 on d2.id = pm.debt_id where d2.seller_id = p_id), 0)
               from public.seller_debts d where d.seller_id = p_id),
    'live', (select count(*) from public.shows s where s.seller_id = p_id and s.status = 'live')
  );
$$;
revoke execute on function public.admin_member_delete_check(uuid) from public, anon, authenticated;

create or replace function public.admin_delete_member(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb := public.admin_member_delete_check(p_id);
  v_email text;
  v_handle text;
  v_files jsonb;
  v_keep bigint;
begin
  if not (c ->> 'found')::boolean then
    raise exception 'Medlemmet findes ikke.';
  end if;
  if (c ->> 'live')::int > 0 then raise exception 'Medlemmet er live lige nu. Vent, til showet er slut.'; end if;
  if (c ->> 'open_orders')::int > 0 then raise exception 'Medlemmet har ordrer, der ikke er afsluttet. Vent, til de er afsluttet og udbetalt.'; end if;
  if (c ->> 'paying')::int > 0 then raise exception 'Medlemmet har en betaling i gang. Prøv igen i morgen.'; end if;
  if (c ->> 'open_issues')::int > 0 then raise exception 'Medlemmet har en åben sag. Luk sagen først.'; end if;
  if (c ->> 'unpaid')::int > 0 then raise exception 'Medlemmet har køb, der venter på betaling. Vent, til de er betalt eller udløbet.'; end if;
  if (c ->> 'debt')::int > 0 then raise exception 'Medlemmet skylder Relived penge for returfragt. Det skal være betalt først.'; end if;

  select u.email into v_email from auth.users u where u.id = p_id;
  v_keep := (c ->> 'orders')::bigint;

  -- Filer, der skal fjernes fra lageret bagefter (serveren gør det): profilbillede, forsider, opslag, varebilleder og klip.
  -- Varer, der står på en ordre, og shows med ordrer bliver stående, og deres filer er ikke med.
  select jsonb_build_object(
    'avatars', (select coalesce(jsonb_agg(p.avatar_path), '[]'::jsonb) from public.profiles p where p.id = p_id and p.avatar_path is not null),
    'covers', coalesce((select jsonb_agg(x) from (
        select p.cover_path as x from public.profiles p where p.id = p_id and p.cover_path is not null
        union all
        select s.cover_path from public.shows s where s.seller_id = p_id and s.cover_path is not null
          and not exists (select 1 from public.orders o where o.show_id = s.id)
        union all
        select img from public.posts po, unnest(po.images) as img where po.seller_id = p_id
      ) t), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(img) from public.items i, unnest(i.images) as img where i.seller_id = p_id
        and not exists (select 1 from public.sales s where s.item_id = i.id)), '[]'::jsonb),
    'clips', coalesce((select jsonb_agg(i.clip_path) from public.items i where i.seller_id = p_id and i.clip_path is not null
        and not exists (select 1 from public.sales s where s.item_id = i.id)), '[]'::jsonb)
  ) into v_files;

  -- Nyhedsbrevet følger mailadressen, ikke kontoen.
  if v_email is not null then
    delete from public.waitlist w where lower(w.email) = lower(v_email);
  end if;
  -- Betalinger, der aldrig blev gennemført (ældre end et døgn), er ikke ordrer og må ikke stå i vejen.
  delete from public.orders o where p_id in (o.buyer_id, o.seller_id) and o.status = 'pending';

  if v_keep = 0 then
    -- Ingen ordrer: serveren sletter login-kontoen, og resten følger med.
    return jsonb_build_object('mode', 'delete', 'email', v_email, 'files', v_files, 'orders', 0);
  end if;

  -- Ordrer bliver stående. Alt andet, der peger på personen, fjernes eller gøres anonymt.
  delete from public.seller_addresses where user_id = p_id;
  delete from public.push_subscriptions where user_id = p_id;
  delete from public.identity_verifications where user_id = p_id;
  delete from public.follows where p_id in (follower_id, seller_id);
  delete from public.reminders where user_id = p_id;
  delete from public.saved_searches where user_id = p_id;
  delete from public.max_bids where user_id = p_id;
  delete from public.offers where p_id in (user_id, seller_id) and sale_id is null;
  delete from public.seller_blocks where p_id in (user_id, seller_id);
  delete from public.show_guests where guest_id = p_id;
  delete from public.show_members where user_id = p_id;
  delete from public.bundle_discounts where seller_id = p_id;
  delete from public.posts where seller_id = p_id;
  delete from public.support_threads where user_id = p_id;
  -- Varer, der aldrig er solgt, og shows uden ordrer. Varer på en ordre bliver stående, men tages af salg.
  delete from public.items i where i.seller_id = p_id and not exists (select 1 from public.sales s where s.item_id = i.id);
  delete from public.shows s where s.seller_id = p_id and s.status <> 'live'
    and not exists (select 1 from public.orders o where o.show_id = s.id)
    and not exists (select 1 from public.sales sa where sa.show_id = s.id);
  update public.items set for_sale = false where seller_id = p_id and for_sale;

  v_handle := 'slettet.' || substr(replace(p_id::text, '-', ''), 1, 8);
  if exists (select 1 from public.profiles p where p.handle = v_handle and p.id <> p_id) then
    v_handle := 'slettet.' || substr(replace(p_id::text, '-', ''), 1, 16);
  end if;
  update public.messages set handle = v_handle where user_id = p_id;
  update public.items set high_handle = v_handle where high_bidder = p_id;
  update public.profiles
     set handle = v_handle, display_name = null, area = null, avatar_path = null, cover_path = null, bio = null
   where id = p_id;

  return jsonb_build_object('mode', 'anonymise', 'email', v_email, 'files', v_files, 'orders', v_keep, 'handle', v_handle);
end;
$$;
revoke execute on function public.admin_delete_member(uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
