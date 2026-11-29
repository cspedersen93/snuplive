-- 0045: reserverede brugernavne. Ingen skal kunne kalde sig "relived", "admin" eller "support" og skrive i chatten,
-- som om de var Relived. Navne, der allerede er i brug, bliver ikke rørt. Relived kan stadig give en konto et
-- reserveret navn fra SQL Editor (dér er der ingen bruger logget ind).

create or replace function public.handle_reserved(p_handle text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(coalesce(p_handle, '')) ~ '^(relived|snuplive|snup\.?live)'
      or regexp_replace(lower(coalesce(p_handle, '')), '[._]', '', 'g') in (
        'admin', 'administrator', 'admins', 'support', 'kundeservice', 'kundesupport', 'hjaelp', 'hjælp', 'help',
        'kontakt', 'contact', 'info', 'moderator', 'mod', 'mods', 'team', 'teamet', 'staff', 'official', 'officiel',
        'system', 'root', 'sikkerhed', 'security', 'betaling', 'payment', 'payments', 'stripe', 'mobilepay',
        'shipmondo', 'null', 'undefined', 'live', 'login', 'konto', 'kurv', 'studio', 'profil'
      );
$$;

create or replace function public.profiles_guard_handle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new; -- Relived selv (SQL Editor og serveren)
  end if;
  if tg_op = 'UPDATE' and new.handle is not distinct from old.handle then
    return new;
  end if;
  if public.handle_reserved(new.handle) then
    raise exception 'Det brugernavn er reserveret. Vælg et andet.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_handle on public.profiles;
create trigger profiles_guard_handle
  before insert or update of handle on public.profiles
  for each row execute function public.profiles_guard_handle();

-- Nye brugere får deres første brugernavn ud fra mailadressen. kontakt@… og admin@… må ikke give et reserveret navn.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base      text;
  candidate text;
  tries     int := 0;
begin
  base := left(regexp_replace(lower(split_part(coalesce(new.email, ''), '@', 1)), '[^a-z0-9._]', '', 'g'), 18);
  if char_length(base) < 3 or public.handle_reserved(base) then
    base := 'bruger';
  end if;
  candidate := base;
  while exists (select 1 from public.profiles p where p.handle = candidate) loop
    tries := tries + 1;
    candidate := base || (floor(random() * 9000) + 1000)::int::text;
    if tries > 20 then
      candidate := 'bruger' || substr(replace(new.id::text, '-', ''), 1, 12);
      exit;
    end if;
  end loop;
  insert into public.profiles (id, handle) values (new.id, candidate);
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.profiles_guard_handle() from public, anon, authenticated;

notify pgrst, 'reload schema';
