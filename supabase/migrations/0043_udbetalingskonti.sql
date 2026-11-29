-- 0043: udbetalingskonti husker, om de hører til Stripes testmiljø eller det rigtige.
-- En sælger, der har oprettet udbetaling med testnøgler, har en testkonto hos Stripe. Den findes ikke, når siden
-- skifter til de rigtige nøgler. Med kolonnen kan siden se forskel, nulstille "klar" og lade sælgeren oprette en ny konto.
-- Køres, mens siden stadig bruger Stripes testnøgler: alle konti, der findes nu, er testkonti.
alter table public.payout_accounts add column if not exists livemode boolean;
update public.payout_accounts set livemode = false where livemode is null;

notify pgrst, 'reload schema';
