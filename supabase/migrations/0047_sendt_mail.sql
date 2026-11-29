-- 0047: husker, at køberen har fået mailen om, at pakken er sendt, så den kun sendes én gang.
alter table public.orders add column if not exists shipped_mail_at timestamptz;
-- Pakker, der allerede er sendt, skal ikke have en mail nu.
update public.orders set shipped_mail_at = coalesce(shipped_at, now()) where shipped_mail_at is null and status in ('shipped', 'completed', 'refunded');

notify pgrst, 'reload schema';
