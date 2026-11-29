import { mailAuctionWins, mailPayReminders, mailShippedMissing } from "@/lib/orderMails";
import { fail, json } from "@/lib/api";
import { adminEmails, sendMail } from "@/lib/mail";
import { SITE_URL, unquoteEnv } from "@/lib/env";
import { sendFollowDigest } from "@/lib/followDigest";
import { sendSearchAlerts } from "@/lib/searchAlerts";
import { dailyMaintenance } from "@/lib/orders";
import { getStripe } from "@/lib/stripe";
import { sweepSupportNotices } from "@/lib/support";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Køres af Vercel én gang i døgnet (se vercel.json). */
export async function GET(req: Request) {
  const secret = unquoteEnv(process.env.CRON_SECRET);
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail("Ingen adgang.", 401);
  const stripe = getStripe();
  const admin = createAdminClient();
  if (!stripe || !admin) return fail("Betaling er ikke sat op.", 503);
  // Hvert trin kører for sig. Fejler ét, kører resten alligevel, og Relived får en mail om det.
  const errors: string[] = [];
  async function step<T>(name: string, fn: () => PromiseLike<T> | T, fallback: T): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      console.error(`[relived] det daglige job: ${name} fejlede`, e);
      errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
      return fallback;
    }
  }
  const rpcCount = async (name: string, fn: string) => {
    const r = await admin.rpc(fn);
    if (r.error && !/does not exist|schema cache/i.test(r.error.message)) throw new Error(r.error.message);
    return typeof r.data === "number" ? r.data : 0;
  };

  // Pengene først: afslut ordrer, send ventende udbetalinger og annullér ubetalte køb.
  const money = await step("ordrer og udbetalinger", () => dailyMaintenance(admin, stripe), null);
  // Shows, der hænger som live uden livstegn fra studiet, bliver lukket.
  const staleShowsEnded = await step("luk hængende shows", () => rpcCount("luk hængende shows", "end_stale_shows"), 0);
  // Supportchatten: svar, der ikke er sendt på mail endnu, og gamle samtaler, der skal slettes.
  const supportMailed = await step("mails fra supportchatten", () => sweepSupportNotices(admin, true), 0);
  const supportDeleted = await step("slet gamle supportsamtaler", () => rpcCount("slet gamle supportsamtaler", "support_cleanup"), 0);
  // Klip fra live-showene: slettes 14 dage efter salget, og når en ting er fjernet.
  const clipsDeleted = await step("slet gamle klip", () => cleanClips(admin), 0);
  // Morgenmail til følgere om dagens shows.
  const followDigest = await step("morgenmail til følgere", () => sendFollowDigest(admin), 0);
  // Søgeagenterne: nye varer, der passer til de gemte søgninger.
  const searchAlerts = await step("søgeagenter", () => sendSearchAlerts(admin), 0);
  // Bud på varer, som sælgeren ikke har svaret på inden 48 timer (0028_bud_paa_varer.sql).
  const offersExpired = await step("udløbne bud", () => rpcCount("udløbne bud", "expire_offers"), 0);
  // Vindere af budsalg, der ikke fik deres mail, da budsalget sluttede (0040_budsalg_mail.sql).
  const auctionMails = await step("mail til vindere af budsalg", () => mailAuctionWins(admin), 0);
  // Køb, der ikke er betalt: én samlet påmindelse til køberen.
  const payReminders = await step("påmindelser om betaling", () => mailPayReminders(admin), 0);

  // Sendte pakker, hvor køberen ikke har fået mailen om det endnu (0047_sendt_mail.sql).
  const shippedMails = await step("mail om sendte pakker", () => mailShippedMissing(admin), 0);

  // Udbetalinger, der er fejlet hos Stripe, skal Relived også kende til.
  const failedTransfers = await step(
    "tjek af fejlede udbetalinger",
    async () => {
      const r = await admin.from("orders").select("id").eq("transfer_status", "failed").limit(50);
      if (r.error) throw new Error(r.error.message);
      return ((r.data ?? []) as { id: string }[]).map((o) => o.id);
    },
    [] as string[],
  );

  if (errors.length || failedTransfers.length) {
    try {
      await sendMail({
        to: adminEmails(),
        subject: errors.length ? `Det daglige job havde ${errors.length === 1 ? "en fejl" : `${errors.length} fejl`}` : `${failedTransfers.length === 1 ? "En udbetaling" : `${failedTransfers.length} udbetalinger`} er fejlet`,
        text: [
          "Hej",
          "",
          ...(errors.length
            ? ["Det daglige job på relived.dk kørte, men disse trin fejlede:", "", ...errors.map((e) => `- ${e}`), "", "De andre trin er kørt. Jobbet prøver igen i morgen.", ""]
            : []),
          ...(failedTransfers.length
            ? [
                `${failedTransfers.length === 1 ? "Denne udbetaling" : "Disse udbetalinger"} til sælgere er fejlet hos Stripe og bliver prøvet igen, når sælgerens konto er i orden:`,
                "",
                ...failedTransfers.map((id) => `- Ordre ${id}`),
                "",
                `${SITE_URL}/admin/sager`,
                "",
              ]
            : []),
          "Venlig hilsen",
          "Relived",
        ].join("\n"),
      });
    } catch (e) {
      console.error("[relived] det daglige job kunne ikke sende mailen om fejl", e);
    }
  }

  return json(
    {
      ...(money ?? {}),
      staleShowsEnded,
      supportMailed,
      supportDeleted,
      clipsDeleted,
      followDigest,
      searchAlerts,
      offersExpired,
      auctionMails,
      payReminders,
      shippedMails,
      failedTransfers: failedTransfers.length,
      errors,
    },
    // Svaret er 200, også når et trin fejlede: resten er kørt, og fejlene står i svaret og i mailen til Relived.
    200,
  );
}

async function cleanClips(admin: NonNullable<ReturnType<typeof createAdminClient>>) {
  const { data, error } = await admin.rpc("clips_to_clean");
  if (error) return 0; // 0015_klip.sql er ikke kørt endnu
  const paths = ((data ?? []) as unknown[]).filter((p): p is string => typeof p === "string" && !!p);
  for (let i = 0; i < paths.length; i += 100) {
    const { error: rmErr } = await admin.storage.from("clips").remove(paths.slice(i, i + 100));
    if (rmErr) console.error("[snuplive] klip blev ikke slettet", rmErr.message);
  }
  return paths.length;
}
