import { mailAuctionWins, mailPayReminders } from "@/lib/orderMails";
import { fail, json } from "@/lib/api";
import { unquoteEnv } from "@/lib/env";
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
  // Shows, der hænger som live uden livstegn fra studiet, bliver lukket.
  const stale = await admin.rpc("end_stale_shows");
  // Supportchatten: svar, der ikke er sendt på mail endnu, og gamle samtaler, der skal slettes.
  const supportMailed = await sweepSupportNotices(admin, true);
  const supportDeleted = await admin.rpc("support_cleanup");
  // Klip fra live-showene: slettes 14 dage efter salget, og når en ting er fjernet.
  const clipsDeleted = await cleanClips(admin);
  // Morgenmail til følgere om dagens shows.
  const followDigest = await sendFollowDigest(admin);
  // Søgeagenterne: nye varer, der passer til de gemte søgninger.
  const searchAlerts = await sendSearchAlerts(admin);
  // Bud på varer, som sælgeren ikke har svaret på inden 48 timer (0028_bud_paa_varer.sql).
  const offersExpired = await admin.rpc("expire_offers");
  // Vindere af budsalg, der ikke fik deres mail, da budsalget sluttede (0040_budsalg_mail.sql).
  const auctionMails = await mailAuctionWins(admin);
  // Køb, der ikke er betalt: én samlet påmindelse til køberen.
  const payReminders = await mailPayReminders(admin);
  return json({
    ...(await dailyMaintenance(admin, stripe)),
    staleShowsEnded: stale.data ?? 0,
    supportMailed,
    supportDeleted: supportDeleted.data ?? 0,
    clipsDeleted,
    followDigest,
    searchAlerts,
    offersExpired: offersExpired.error ? 0 : (offersExpired.data ?? 0),
    auctionMails,
    payReminders,
  });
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
