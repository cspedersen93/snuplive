import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { missingColumn } from "@/lib/pickup";

// Gebyr for virksomheder (0049_erhvervsgebyr.sql, besluttet 13. december 2026).
//
// Fra 1. februar 2027 betaler en sælger, der sælger som virksomhed:
//   1. 3 % af varernes pris. Prisen er uden moms, og 25 % moms lægges oveni.
//   2. Den del af Stripes gebyr for betalingen, der svarer til varernes pris. Det beløb er med moms.
// Private sælgere betaler aldrig noget for at sælge. Virksomheder, der var oprettet som sælger med
// Virksomhed og CVR-nummer senest 31. januar 2027, betaler heller ikke (lib/shopOffer.ts og vilkårene punkt 8).
//
// Om en ordre har et gebyr, afgør databasen i det øjeblik, ordren bliver betalt (orders.seller_fee_pct). Her regnes
// kun beløbet ud, når pengene sendes til sælgeren. Uden kolonnen (filen er ikke kørt) er der intet gebyr.

/** Gebyret i procent af varernes pris. Samme tal som i seller_fee_pct i databasen. */
export const SELLER_FEE_PCT = 3;
/** Første dag med gebyr (dansk tid). Samme dato som i seller_fee_pct i databasen. */
export const SELLER_FEE_FROM = "2027-02-01";
/** Datoen, som den står på siden. */
export const SELLER_FEE_FROM_TEXT = "1. februar 2027";

const FEE_START = Date.parse("2027-01-31T23:00:00Z"); // 1. februar 2027 kl. 00.00 dansk vintertid

/**
 * Gebyret i procent for et salg, eller null. Samme regel som seller_fee_pct i databasen. Bruges til tekster og test.
 * Det er databasen, der bestemmer, hvad der står på ordren.
 */
export function sellerFeePct(
  seller: { seller_type?: string | null; business_since?: string | null; seller_terms_at?: string | null },
  paidAt: Date | number,
): number | null {
  const at = typeof paidAt === "number" ? paidAt : paidAt.getTime();
  if (at < FEE_START) return null;
  if (seller.seller_type !== "business") return null;
  const since = Date.parse(seller.business_since ?? seller.seller_terms_at ?? "");
  if (Number.isFinite(since) && since < FEE_START) return null;
  return SELLER_FEE_PCT;
}

/** Momsen på gebyret i procent. */
export const SELLER_FEE_VAT_PCT = 25;

/** De 3 % i øre af varernes pris i kroner. Uden moms. */
export const commissionOre = (itemsAmount: number, pct: number) => Math.max(0, Math.round(itemsAmount * pct));

/**
 * Sælgerens del af Stripes gebyr for betalingen, i øre: den del, der svarer til varernes pris. Køberen har også betalt
 * fragt og køberbeskyttelse i samme betaling, og en betaling kan dække ordrer hos flere sælgere. Den del af gebyret
 * betaler sælgeren ikke.
 */
export function stripeFeeShare(feeOre: number, itemsAmount: number, paymentTotal: number) {
  if (feeOre <= 0 || itemsAmount <= 0) return 0;
  if (paymentTotal <= itemsAmount) return feeOre;
  return Math.round((feeOre * itemsAmount) / paymentTotal);
}

export interface SellerFee {
  pct: number;
  /** Procenten af varernes pris, i øre. Uden moms. */
  commission: number;
  /** Sælgerens del af det gebyr, Stripe tog for betalingen, i øre. Med moms. */
  stripe: number;
}

/** Gebyret delt op til opgørelsen: uden moms, moms og i alt, i øre. */
export function feeParts(f: Pick<SellerFee, "commission" | "stripe">) {
  const commissionVat = Math.round((f.commission * SELLER_FEE_VAT_PCT) / 100);
  const stripeEx = Math.round((f.stripe * 100) / (100 + SELLER_FEE_VAT_PCT));
  const stripeVat = f.stripe - stripeEx;
  const ex = f.commission + stripeEx;
  const vat = commissionVat + stripeVat;
  return { commissionEx: f.commission, commissionVat, stripeEx, stripeVat, ex, vat, incl: ex + vat };
}

/** Det, der trækkes fra udbetalingen, i øre: begge dele med moms. */
export const sellerFeeTotal = (f: SellerFee | null) => (f ? feeParts(f).incl : 0);

interface FeeCols {
  seller_fee_pct: number | string | null;
  seller_commission_ore: number | null;
  seller_stripe_fee_ore: number | null;
}

/** Gebyrerne, der allerede står på ordrerne (til sælgerens oversigt). Tom, hvis filen ikke er kørt. */
export async function fetchSellerFees(sb: SupabaseClient, orderIds: string[]): Promise<Record<string, SellerFee & { settled: boolean }>> {
  const out: Record<string, SellerFee & { settled: boolean }> = {};
  if (!orderIds.length) return out;
  const { data, error } = await sb.from("orders").select("id,seller_fee_pct,seller_commission_ore,seller_stripe_fee_ore").in("id", orderIds);
  if (error) {
    if (missingColumn(error)) return out;
    throw error;
  }
  for (const r of (data ?? []) as unknown as (FeeCols & { id: string })[]) {
    const pct = Number(r.seller_fee_pct);
    if (!r.seller_fee_pct || !(pct > 0)) continue;
    out[r.id] = { pct, commission: r.seller_commission_ore ?? 0, stripe: r.seller_stripe_fee_ore ?? 0, settled: r.seller_commission_ore != null };
  }
  return out;
}

/** Det, Stripe faktisk tog for betalingen, i øre. Kaster, hvis det ikke kan læses endnu. */
async function stripeFeeOfCharge(stripe: Stripe, chargeId: string): Promise<number> {
  const charge = await stripe.charges.retrieve(chargeId, { expand: ["balance_transaction"] });
  const bt = charge.balance_transaction;
  if (!bt || typeof bt === "string") throw new Error("Stripes gebyr for betalingen kan ikke læses endnu");
  if (bt.currency !== "dkk") throw new Error(`Stripes gebyr står i ${bt.currency}, ikke i kroner`);
  return Math.max(0, bt.fee);
}

/**
 * Gebyret for én ordre, når pengene skal sendes til sælgeren.
 * - null: ordren har intet gebyr (privat sælger, virksomhed med gratis for livstid, betalt før 1. februar 2027,
 *   eller filen er ikke kørt).
 * - Ellers de to beløb. Første gang læses Stripes gebyr og gemmes på ordren, så beløbet er det samme, hvis
 *   udbetalingen bliver forsøgt igen.
 * Kaster, hvis Stripes gebyr ikke kan læses. Så venter udbetalingen til næste forsøg, i stedet for at der bliver
 * trukket et gættet beløb.
 */
export async function sellerFeeForOrder(
  admin: SupabaseClient,
  stripe: Stripe,
  order: { id: string; items_amount: number; total_amount: number; stripe_charge: string | null },
): Promise<SellerFee | null> {
  const { data, error } = await admin.from("orders").select("seller_fee_pct,seller_commission_ore,seller_stripe_fee_ore").eq("id", order.id).maybeSingle();
  if (error) {
    if (missingColumn(error)) return null;
    throw error;
  }
  const row = data as unknown as FeeCols | null;
  const pct = Number(row?.seller_fee_pct);
  if (!row?.seller_fee_pct || !(pct > 0)) return null;
  if (row.seller_commission_ore != null && row.seller_stripe_fee_ore != null) {
    return { pct, commission: row.seller_commission_ore, stripe: row.seller_stripe_fee_ore };
  }

  const commission = commissionOre(order.items_amount, pct);
  let stripeFee = 0;
  if (order.stripe_charge) {
    const fee = await stripeFeeOfCharge(stripe, order.stripe_charge);
    // Sælgeren betaler den del af gebyret, der svarer til varernes pris i forhold til hele betalingen.
    const { data: same, error: sameErr } = await admin.from("orders").select("total_amount").eq("stripe_charge", order.stripe_charge);
    if (sameErr) throw sameErr;
    const paymentTotal = ((same ?? []) as { total_amount: number }[]).reduce((a, o) => a + (Number(o.total_amount) || 0), 0);
    stripeFee = stripeFeeShare(fee, order.items_amount, paymentTotal);
  }
  const upd = await admin
    .from("orders")
    .update({ seller_commission_ore: commission, seller_stripe_fee_ore: stripeFee, seller_fee_vat_ore: feeParts({ commission, stripe: stripeFee }).vat })
    .eq("id", order.id);
  if (upd.error) throw upd.error;
  return { pct, commission, stripe: stripeFee };
}
