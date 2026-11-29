import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { missingColumn } from "@/lib/pickup";
import { paymentsAreTest } from "@/lib/stripe";

/**
 * Udbetalingskonti og Stripes to miljøer (0043_udbetalingskonti.sql). En konto oprettet med testnøgler findes ikke
 * hos Stripe, når siden kører med de rigtige nøgler (og omvendt). Kolonnen `livemode` husker, hvor kontoen hører til.
 * Før filen er kørt, findes kolonnen ikke, og alt virker som før.
 */

/** Kører siden med Stripes rigtige nøgler lige nu? */
export const payoutsLive = () => !paymentsAreTest();

let checked: { live: boolean; done: Promise<number> } | null = null;

/**
 * Konti fra det andet miljø kan ikke få penge. De sættes til "ikke klar", så sælgeren ser, at udbetaling skal
 * tilknyttes igen, og så ordrer venter i stedet for at fejle. Køres én gang pr. serverproces. Returnerer antallet.
 */
export function retireForeignAccounts(admin: SupabaseClient): Promise<number> {
  const live = payoutsLive();
  if (checked && checked.live === live) return checked.done;
  const done = (async () => {
    const { data, error } = await admin
      .from("payout_accounts")
      .update({ payouts_enabled: false, details_submitted: false, updated_at: new Date().toISOString() })
      .eq("livemode", !live)
      .eq("payouts_enabled", true)
      .select("user_id,payouts_enabled");
    if (error) {
      if (!missingColumn(error)) {
        console.error("[snuplive] kunne ikke nulstille udbetalingskonti fra det andet miljø", error);
        checked = null; // prøv igen næste gang
      }
      return 0;
    }
    return data?.length ?? 0;
  })();
  checked = { live, done };
  return done;
}

export interface PayoutRow {
  stripe_account_id: string;
  payouts_enabled: boolean;
  /** true = rigtig konto, false = testkonto, null/undefined = ukendt (filen er ikke kørt, eller en gammel række). */
  livemode?: boolean | null;
}

/** Sælgerens konto med miljø, hvis kolonnen findes. */
export async function payoutRow(admin: SupabaseClient, userId: string): Promise<PayoutRow | null> {
  const q = await admin.from("payout_accounts").select("stripe_account_id,payouts_enabled,livemode").eq("user_id", userId).maybeSingle();
  if (!q.error) return (q.data as PayoutRow | null) ?? null;
  if (!missingColumn(q.error)) throw q.error;
  const old = await admin.from("payout_accounts").select("stripe_account_id,payouts_enabled").eq("user_id", userId).maybeSingle();
  if (old.error) throw old.error;
  return (old.data as PayoutRow | null) ?? null;
}

/** Hører kontoen til det andet miljø end det, siden kører i nu? */
export const foreignAccount = (row: PayoutRow | null) => Boolean(row && typeof row.livemode === "boolean" && row.livemode !== payoutsLive());

/** Stripes svar, når kontoen ikke findes i dette miljø. */
export function accountGone(e: unknown) {
  const err = e as { code?: string; statusCode?: number; message?: string } | null;
  if (!err) return false;
  return err.code === "resource_missing" || err.code === "account_invalid" || /no such account|does not have access to account/i.test(err.message ?? "");
}

/** Gem sælgerens konto. Miljøet skrives med, når kolonnen findes. */
export async function savePayoutAccount(admin: SupabaseClient, userId: string, accountId: string) {
  const base = { user_id: userId, stripe_account_id: accountId, payouts_enabled: false, details_submitted: false, updated_at: new Date().toISOString() };
  const q = await admin.from("payout_accounts").upsert({ ...base, livemode: payoutsLive() });
  if (!q.error) return;
  if (!missingColumn(q.error)) throw q.error;
  const old = await admin.from("payout_accounts").upsert(base);
  if (old.error) throw old.error;
}

/** Opret sælgerens konto hos Stripe i det miljø, siden kører i. */
export function createSellerAccount(stripe: Stripe, user: { id: string; email?: string | null }) {
  return stripe.accounts.create(
    {
      country: "DK",
      email: user.email ?? undefined,
      business_type: "individual",
      controller: {
        stripe_dashboard: { type: "express" },
        fees: { payer: "application" },
        losses: { payments: "application" },
        requirement_collection: "stripe",
      },
      capabilities: { transfers: { requested: true } },
      business_profile: {
        mcc: "5931",
        product_description: "Salg af brugte varer i live-shows på Relived",
      },
      metadata: { snuplive_user: user.id },
    },
    // Testmiljøet beholder den gamle nøgle. Det rigtige miljø får sin egen, så en testkonto aldrig genbruges.
    { idempotencyKey: payoutsLive() ? `account-live-${user.id}` : `account-${user.id}` },
  );
}
