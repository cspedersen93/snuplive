import { fail, json } from "@/lib/api";
import { mailPayReminders } from "@/lib/orderMails";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Et show er netop slut: køberne får en mail om de varer, de har købt i showet og ikke har betalt, med fristen
 * (1 time efter showet). Studiet og seerne kalder den, når showet slutter. Den kan kaldes af alle, for den gør kun
 * én ting: sender den ene mail til hver køber, og kun én gang (sales.won_mail_at, 0040), og kun for shows, der er slut.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = createAdminClient();
  if (!admin) return fail("Databasen er ikke sat op endnu.", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("Ukendt show.", 400);
  return json({ ok: true, sent: await mailPayReminders(admin, id) });
}
