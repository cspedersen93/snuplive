import { NextResponse } from "next/server";
import { accountGone, createSellerAccount, foreignAccount, payoutRow, savePayoutAccount } from "@/lib/payouts";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getUserInfo } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Sender sælgeren til Stripe for at tilknytte sin bankkonto (opretter kontoen første gang). */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const back = (q: string) => NextResponse.redirect(new URL(`/studio?udbetaling=${q}`, origin), 303);
  const stripe = getStripe();
  const admin = createAdminClient();
  if (!stripe || !admin) return back("ikke-sat-op");

  const supabase = await createClient();
  const user = await getUserInfo(supabase);
  if (!user) return NextResponse.redirect(new URL("/login?next=/studio", origin), 303);
  const { data: profile } = await supabase.from("profiles").select("is_seller").eq("id", user.id).maybeSingle();
  if (!profile?.is_seller) return back("ikke-saelger");

  try {
    let acct = await payoutRow(admin, user.id);
    // En konto fra Stripes andet miljø (testkonto, når siden kører med rigtige nøgler) kan ikke bruges: lav en ny.
    if (acct && foreignAccount(acct)) acct = null;
    const link = async (account: string) =>
      stripe.accountLinks.create({
        account,
        type: "account_onboarding",
        refresh_url: `${origin}/api/stripe/connect`,
        return_url: `${origin}/api/stripe/connect/retur`,
      });
    const fresh = async () => {
      const created = await createSellerAccount(stripe, user);
      await savePayoutAccount(admin, user.id, created.id);
      return created.id;
    };
    if (!acct) return NextResponse.redirect((await link(await fresh())).url, 303);
    try {
      return NextResponse.redirect((await link(acct.stripe_account_id)).url, 303);
    } catch (e) {
      // Uden 0043 kender siden ikke kontoens miljø. Siger Stripe, at kontoen ikke findes, er det en testkonto.
      if (!accountGone(e)) throw e;
      return NextResponse.redirect((await link(await fresh())).url, 303);
    }
  } catch (e) {
    console.error("[snuplive] connect fejlede", e);
    return back("fejl");
  }
}
