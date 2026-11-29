-- 0044: sælgeren kan selv markere en pakke med Reliveds label som afleveret, når der er lagt et billede af pakken op.
-- Billederne ligger i den lukkede mappe "issues" (som billederne i sager) under sælgerens egen mappe.
-- Fragtfirmaets scanning tæller stadig, når sporingen virker. Uden sporing er billedet sælgerens dokumentation.
alter table public.orders add column if not exists handin_photos text[] not null default '{}';
alter table public.orders add column if not exists handin_at timestamptz;
alter table public.orders drop constraint if exists orders_handin_photos_max;
alter table public.orders add constraint orders_handin_photos_max check (cardinality(handin_photos) <= 2);

notify pgrst, 'reload schema';
