import { fail, json } from "@/lib/api";
import { handinReady, HANDIN_PHOTOS_MAX } from "@/lib/handin";
import { mailHandedIn } from "@/lib/orderMails";
import { markHandedIn, markHandedInTest } from "@/lib/orders";
import { shipmondoSandbox } from "@/lib/shipmondo";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Sælgeren markerer en pakke med Reliveds label som afleveret.
 * - Med rigtige labels (0044_afleveret_billede.sql): kræver mindst ét billede af pakken, som sælgeren har lagt i den
 *   lukkede mappe. Ordren bliver "Sendt", og køberen får en mail. Scanner fragtfirmaet pakken, opdateres sporingen stadig.
 * - I testfasen (Shipmondos sandbox): uden billede, for testlabels bliver aldrig scannet.
 * Før 0044 er kørt, svarer adressen nej med rigtige labels, som i 0042.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = createAdminClient();
  if (!admin) return fail("Betaling er ikke sat op.", 503);
  const uid = await getUserId(await createClient());
  if (!uid) return fail("Log ind igen.", 401);
  const body = (await req.json().catch(() => ({}))) as { photos?: unknown };
  const photos = Array.isArray(body.photos) ? body.photos.filter((p): p is string => typeof p === "string") : [];
  try {
    if (!photos.length && shipmondoSandbox()) {
      if (!(await markHandedInTest(admin, id, uid))) return fail("Ordren kan ikke markeres som sendt.", 409);
      return json({ ok: true });
    }
    if (!(await handinReady(admin))) return fail("Pakken bliver markeret som sendt, når fragtfirmaet har scannet den.", 409);
    if (!photos.length) return fail("Læg et billede af pakken op, så labelen kan læses.", 400);
    if (photos.length > HANDIN_PHOTOS_MAX) return fail(`Du kan højst lægge ${HANDIN_PHOTOS_MAX} billeder op.`, 400);
    const res = await markHandedIn(admin, id, uid, photos);
    if (res === "photos") return fail("Billedet kunne ikke findes. Læg det op igen.", 400);
    if (res === "state") return fail("Ordren kan ikke markeres som sendt.", 409);
    await mailHandedIn(admin, id);
    return json({ ok: true });
  } catch (e) {
    console.error("[relived] pakken kunne ikke markeres som afleveret", id, e);
    return fail("Noget gik galt. Prøv igen.", 500);
  }
}
