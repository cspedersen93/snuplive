import type { Metadata } from "next";
import Link from "next/link";
import AccountNav from "@/components/AccountNav";
import SetupNotice from "@/components/SetupNotice";
import { requireProfile } from "@/lib/auth";
import { COMPANY } from "@/lib/company";
import { dayLabel, kr, krOre } from "@/lib/format";
import { missingColumn } from "@/lib/pickup";
import { feeParts, SELLER_FEE_PCT, SELLER_FEE_VAT_PCT } from "@/lib/sellerFee";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Opgørelse over gebyrer", robots: { index: false } };

interface Row {
  id: string;
  completed_at: string | null;
  items_amount: number;
  seller_fee_pct: number | string | null;
  seller_commission_ore: number | null;
  seller_stripe_fee_ore: number | null;
}

const monthKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit" }).format(new Date(iso)).slice(0, 7);
const monthName = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  const s = new Intl.DateTimeFormat("da-DK", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15)));
  return s[0].toUpperCase() + s.slice(1);
};

/**
 * Opgørelse til virksomheder over gebyret (0049_erhvervsgebyr.sql): pr. måned, hver ordre med beløb uden moms, og til
 * sidst i alt uden moms, moms og i alt med moms. Private sælgere og virksomheder med gratis for livstid har ingen gebyrer.
 */
export default async function Opgoerelse({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const want = (await searchParams).m ?? null;
  const ctx = await requireProfile("/studio/opgoerelse");
  if (!ctx) return <SetupNotice />;
  const { supabase, uid, profile } = ctx;

  const q = await supabase
    .from("orders")
    .select("id,completed_at,items_amount,seller_fee_pct,seller_commission_ore,seller_stripe_fee_ore")
    .eq("seller_id", uid)
    .eq("status", "completed")
    .eq("transfer_status", "done")
    .not("seller_commission_ore", "is", null)
    .order("completed_at", { ascending: false })
    .limit(2000);
  // Før databasefilen er kørt, findes kolonnerne ikke, og der er ingen gebyrer at vise.
  if (q.error && !missingColumn(q.error)) throw q.error;
  const rows = ((q.data ?? []) as unknown as Row[]).filter((r) => r.completed_at && r.seller_commission_ore != null);

  const months = [...new Set(rows.map((r) => monthKey(r.completed_at as string)))];
  const month = want && months.includes(want) ? want : (months[0] ?? null);
  const list = rows.filter((r) => month && monthKey(r.completed_at as string) === month).reverse();
  const parts = list.map((r) => feeParts({ commission: r.seller_commission_ore ?? 0, stripe: r.seller_stripe_fee_ore ?? 0 }));
  const sum = parts.reduce((a, p) => ({ commissionEx: a.commissionEx + p.commissionEx, stripeEx: a.stripeEx + p.stripeEx, ex: a.ex + p.ex, vat: a.vat + p.vat, incl: a.incl + p.incl }), { commissionEx: 0, stripeEx: 0, ex: 0, vat: 0, incl: 0 });
  const p = profile as unknown as { business_name?: string | null; business_cvr?: string | null; handle: string };

  return (
    <div className="wrap dash">
      <AccountNav profile={profile} active="studio" />
      <div className="dpanel">
        <div className="statement">
          <nav className="crumbs" aria-label="Brødkrummer">
            <Link href="/studio">Mine shows</Link>
            <span aria-hidden="true">/</span>
            <span>Opgørelse</span>
          </nav>
          <h1 className="h3" style={{ fontSize: "1.5rem" }}>Opgørelse over gebyrer{month ? `: ${monthName(month)}` : ""}</h1>

          {!month ? (
            <p className="muted">
              Der er ingen gebyrer at vise. Private sælgere betaler aldrig gebyr, og virksomheder, der var oprettet som sælger senest
              31. januar 2027, sælger gratis. Læs mere i <Link href="/vilkaar#butikker">vilkårene, punkt 8</Link>.
            </p>
          ) : (
            <>
              {months.length > 1 ? (
                <p className="statement-months">
                  {months.map((m) => (
                    <Link key={m} href={`/studio/opgoerelse?m=${m}`} aria-current={m === month ? "page" : undefined}>{monthName(m)}</Link>
                  ))}
                </p>
              ) : null}
              <div className="statement-parties">
                <div>
                  <span className="label">Fra</span>
                  <b>{COMPANY.name}</b>
                  <span>CVR {COMPANY.cvr}</span>
                  <span>{COMPANY.address}</span>
                </div>
                <div>
                  <span className="label">Til</span>
                  <b>{p.business_name ?? `@${p.handle}`}</b>
                  {p.business_cvr ? <span>CVR {p.business_cvr}</span> : null}
                </div>
              </div>
              <div className="statement-scroll">
                <table className="statement-table">
                  <caption className="sr-only">Gebyrer pr. ordre i {monthName(month)}, beløb uden moms</caption>
                  <thead>
                    <tr>
                      <th scope="col">Udbetalt</th>
                      <th scope="col">Ordre</th>
                      <th scope="col" className="num">Varer</th>
                      <th scope="col" className="num">{SELLER_FEE_PCT} % af varer</th>
                      <th scope="col" className="num">Stripes gebyr</th>
                      <th scope="col" className="num">I alt uden moms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((r, i) => (
                      <tr key={r.id}>
                        <td>{dayLabel(r.completed_at as string)}</td>
                        <td className="mono">{r.id.slice(0, 8)}</td>
                        <td className="num">{kr(r.items_amount)}</td>
                        <td className="num">{krOre(parts[i].commissionEx)}</td>
                        <td className="num">{krOre(parts[i].stripeEx)}</td>
                        <td className="num">{krOre(parts[i].ex)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={3}>I alt uden moms</th>
                      <td className="num">{krOre(sum.commissionEx)}</td>
                      <td className="num">{krOre(sum.stripeEx)}</td>
                      <td className="num">{krOre(sum.ex)}</td>
                    </tr>
                    <tr>
                      <th scope="row" colSpan={5}>Moms ({SELLER_FEE_VAT_PCT} %)</th>
                      <td className="num">{krOre(sum.vat)}</td>
                    </tr>
                    <tr className="total">
                      <th scope="row" colSpan={5}>I alt med moms</th>
                      <td className="num">{krOre(sum.incl)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="fine">
                Beløbene er trukket fra dine udbetalinger for de viste ordrer. Alle beløb pr. ordre er uden moms. Stripes gebyr er den
                del af gebyret for køberens betaling, der svarer til varernes pris. Reglerne står i{" "}
                <Link href="/vilkaar#butikker">vilkårene, punkt 8</Link>.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
