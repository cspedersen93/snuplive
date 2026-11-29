import { fail, json } from "@/lib/api";
import { mailShipped } from "@/lib/orderMails";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Sælgeren har selv sendt pakken (mark_shipped): køberen får en mail om det. Kaldes af studiet lige efter.
 * Mailen sendes kun én gang pr. ordre og kun for sælgerens egne ordrer (0047_sendt_mail.sql). Uden databasefilen sker der ingenting.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = createAdminClient();
  if (!admin) return fail("Databasen er ikke sat op endnu.", 503);
  const uid = await getUserId(await createClient());
  if (!uid) return fail("Log ind igen.", 401);
  return json({ ok: true, sent: await mailShipped(admin, id, uid) });
}
