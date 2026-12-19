import { fail, json } from "@/lib/api";
import { COMPANY } from "@/lib/company";
import { isAdminEmail, mailProblem, sendMail } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getUserInfo } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MAX_SUBJECT = 150;
const MAX_TEXT = 5000;

/**
 * Admin skriver en mail til ét medlem fra Backoffice: { user, subject, text }.
 * Mailen sendes fra Relived med svar til kontakt-adressen, så medlemmets svar lander der. Admin får selv en kopi.
 * Det er en personlig besked om medlemmets konto, show eller ordre, ikke et nyhedsbrev: der er ingen afmelding i den.
 */
export async function POST(req: Request) {
  const user = await getUserInfo(await createClient());
  if (!user || !isAdminEmail(user.email)) return fail("Ingen adgang.", 403);
  const admin = createAdminClient();
  if (!admin) return fail("Databasen er ikke sat op.", 503);
  const body = (await req.json().catch(() => ({}))) as { user?: unknown; subject?: unknown; text?: unknown };
  if (typeof body.user !== "string" || !/^[0-9a-f-]{36}$/i.test(body.user)) return fail("Ukendt medlem.", 400);
  const subject = typeof body.subject === "string" ? body.subject.replace(/\s+/g, " ").trim() : "";
  const text = typeof body.text === "string" ? body.text.replace(/\r\n/g, "\n").trim() : "";
  if (!subject) return fail("Skriv et emne.", 400);
  if (subject.length > MAX_SUBJECT) return fail(`Emnet må højst være ${MAX_SUBJECT} tegn.`, 400);
  if (text.length < 10) return fail("Skriv en besked.", 400);
  if (text.length > MAX_TEXT) return fail(`Beskeden må højst være ${MAX_TEXT} tegn.`, 400);

  const target = await admin.auth.admin.getUserById(body.user.toLowerCase());
  const to = target.data?.user?.email;
  if (target.error || !to) return fail("Medlemmet har ingen mailadresse.", 404);
  // En lukket konto (Slet bruger) har en adresse, der ikke findes.
  if (/^slettet-[0-9a-f]+@relived\.dk$/i.test(to)) return fail("Kontoen er lukket, så medlemmet kan ikke få mail.", 409);

  const ok = await sendMail({ to: [to], subject, text, replyTo: [COMPANY.email] });
  if (!ok) return fail(mailProblem(), 502);
  // Kopi til den, der sendte, så der er noget at slå op i bagefter. Fejler kopien, er mailen stadig sendt.
  const copy = user.email
    ? await sendMail({ to: [user.email], subject: `Kopi: ${subject}`, text: `Sendt til ${to} fra Backoffice.\n\n${text}`, replyTo: [to] })
    : false;
  console.info("[relived] admin", user.email, "skrev til medlem", body.user, "emne:", subject);
  return json({ ok: true, copy });
}
