import { fail, json } from "@/lib/api";
import { isAdminEmail } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getUserInfo } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Result = {
  mode: "delete" | "anonymise";
  orders: number;
  handle?: string;
  files?: Partial<Record<"avatars" | "covers" | "items" | "clips", string[]>>;
};

/**
 * Admin sletter et medlem (0049_slet_medlem.sql): { user, confirm: "SLET" }.
 * Uden ordrer slettes medlemmet helt. Med ordrer bliver ordrerne stående (de skal gemmes i fem år), og kontoen lukkes:
 * navn, e-mail, billeder, adresse, følgere, usolgte varer og shows uden ordrer fjernes, og der kan ikke logges ind igen.
 * Databasen nægter, så længe en ordre, en sag, en betaling eller et show er i gang. Det kan ikke fortrydes.
 */
export async function POST(req: Request) {
  const user = await getUserInfo(await createClient());
  if (!user || !isAdminEmail(user.email)) return fail("Ingen adgang.", 403);
  const admin = createAdminClient();
  if (!admin) return fail("Databasen er ikke sat op.", 503);
  const body = (await req.json().catch(() => ({}))) as { user?: unknown; confirm?: unknown };
  if (typeof body.user !== "string" || !/^[0-9a-f-]{36}$/i.test(body.user)) return fail("Ukendt medlem.", 400);
  if (body.confirm !== "SLET") return fail("Skriv SLET for at bekræfte.", 400);
  const id = body.user.toLowerCase();
  if (id === user.id) return fail("Du kan ikke slette din egen konto her.", 409);

  const target = await admin.auth.admin.getUserById(id);
  if (target.error || !target.data?.user) return fail("Medlemmet findes ikke.", 404);
  if (isAdminEmail(target.data.user.email)) return fail("En administrator kan ikke slettes her.", 409);

  const { data, error } = await admin.rpc("admin_delete_member", { p_id: id });
  if (error) {
    const missing = /admin_delete_member/.test(error.message) && /find|exist|schema cache/i.test(error.message);
    return fail(missing ? "Kør først 0049_slet_medlem.sql i Supabase." : error.message, missing ? 503 : 409);
  }
  const res = data as Result;

  if (res.mode === "delete") {
    const del = await admin.auth.admin.deleteUser(id);
    if (del.error) return fail(`Medlemmet kunne ikke slettes: ${del.error.message}`, 500);
  } else {
    // Ordrerne bliver stående, så login-kontoen kan ikke slettes. Mailen skiftes ud, og kontoen spærres.
    const upd = await admin.auth.admin.updateUserById(id, {
      email: `slettet-${id.replace(/-/g, "").slice(0, 12)}@relived.dk`,
      email_confirm: true,
      user_metadata: {},
      ban_duration: "876000h",
    });
    if (upd.error) return fail(`Profilen er gjort anonym, men login-mailen kunne ikke skiftes: ${upd.error.message}. Prøv igen.`, 500);
  }

  // Billeder og klip fjernes fra lageret til sidst. Fejler det, er medlemmet stadig slettet, og filerne står i loggen.
  const left: string[] = [];
  for (const bucket of ["avatars", "covers", "items", "clips"] as const) {
    const paths = (res.files?.[bucket] ?? []).filter((p) => typeof p === "string" && p);
    for (let i = 0; i < paths.length; i += 100) {
      const rm = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (rm.error) left.push(`${bucket}: ${rm.error.message}`);
    }
  }
  if (left.length) console.error("[relived] slet medlem: filer blev ikke fjernet", id, left.join(" | "));
  console.info("[relived] admin", user.email, res.mode === "delete" ? "slettede medlem" : "lukkede og anonymiserede medlem", id, "ordrer:", res.orders);
  return json({ ok: true, mode: res.mode, orders: res.orders, handle: res.handle ?? null });
}
