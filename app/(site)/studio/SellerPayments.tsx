import Link from "next/link";
import { IconBox, IconCard, IconInfo } from "@/components/Icons";
import PickupConfirm from "@/components/PickupConfirm";
import { itemMeta } from "@/components/Screen";
import { CARRIERS, isCarrier, LABEL_WEIGHTS, sentTrackingText, trackingText } from "@/lib/carriers";
import { issuePhotos } from "@/lib/issueProof";
import { fetchReturns, sellerDebt, type OrderReturn } from "@/lib/returns";
import { ISSUE_REASONS, isIssueReason } from "@/lib/issues";
import { clock, dayLabel, kr, krOre } from "@/lib/format";
import { fetchPickupMarks } from "@/lib/pickup";
import { feeParts, fetchSellerFees, sellerFeeTotal } from "@/lib/sellerFee";
import { DELIVERED_COMPLETE_DAYS, DELIVERY, OFFER_PAY_HOURS, PAY_TIME_TEXT, sellerPayout, PARCELS } from "@/lib/pricing";
import { handinReady } from "@/lib/handin";
import { retireForeignAccounts } from "@/lib/payouts";
import { hasShipmondo, shipmondoSandbox } from "@/lib/shipmondo";
import { getStripe, stripeTestMode } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CancelReservation, HandedIn, LabelMaker, RefundButton, SenderAddressForm, ShipForm } from "./OrderActions";

type ItemInfo = { name: string; size: string | null; condition: string | null };

interface SellerOrder {
  id: string;
  status: "paid" | "shipped" | "completed" | "refunded";
  delivery: "ship" | "pickup";
  items_amount: number;
  shipping_amount: number;
  total_amount: number;
  ship_name: string | null;
  ship_line1: string | null;
  ship_line2: string | null;
  ship_postal_code: string | null;
  ship_city: string | null;
  buyer_phone: string | null;
  carrier: string | null;
  tracking: string | null;
  transfer_status: "none" | "pending" | "done" | "failed";
  paid_at: string | null;
  sp_carrier: string | null;
  sp_id: string | null;
  sp_name: string | null;
  sp_address: string | null;
  sp_zipcode: string | null;
  sp_city: string | null;
  shipmondo_shipment_id: number | null;
  labelless_code: string | null;
  tracking_status: string | null;
  delivered_at: string | null;
  issue_open: boolean;
  issues: { id: string; reason: string; message: string; status: string; created_at: string }[];
  buyer: { handle: string } | null;
  show: { title: string } | null;
  sales: { id: string; price: number; item: ItemInfo | null }[];
}

interface Reservation {
  id: string;
  price: number;
  created_at: string;
  item: ItemInfo | null;
  buyer: { handle: string } | null;
  order: { status: string } | null;
}

const at = (iso: string | null) => (iso ? `${dayLabel(iso).toLowerCase()} kl. ${clock(iso)}` : "");

/** Køberen har meldt et problem: vis det til sælgeren. */
function IssueNote({ o, photos, ret }: { o: SellerOrder; photos: Record<string, string[]>; ret?: OrderReturn }) {
  const issue = (o.issues ?? []).find((i) => i.status === "open");
  if (!o.issue_open || !issue) return null;
  return (
    <div className="issue-note" role="status">
      <b>Køberen har meldt et problem {at(issue.created_at)}</b>
      <span>
        {isIssueReason(issue.reason) ? ISSUE_REASONS[issue.reason] : "Problem"}: <q>{issue.message}</q>
      </span>
      {photos[issue.id]?.length ? (
        <span className="issue-ph">
          {photos[issue.id].map((url, n) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Køberens billede ${n + 1}`} />
            </a>
          ))}
        </span>
      ) : null}
      {ret ? (
        <span>
          Relived har givet køberen medhold. Køberen sender varen retur
          {ret.manual ? " til din adresse" : ` til ${ret.sp_name}, ${ret.sp_address}, ${ret.sp_zipcode} ${ret.sp_city}`} og får pengene tilbage.
          {!ret.manual && ret.price ? ` Når køberen har sendt pakken, trækkes returfragten (${kr(ret.price)}) fra din næste udbetaling.` : ""}
        </span>
      ) : (
        <span>Pengene holdes tilbage, mens Relived kigger på sagen. Du har fået en mail, du kan svare på.</span>
      )}
    </div>
  );
}

const NOTICE: Record<string, [string, string]> = {
  klar: ["ok", "Din udbetaling er klar. Pengene fra dine salg går nu til din bankkonto via Stripe."],
  mangler: ["", "Stripe mangler stadig nogle oplysninger. Tryk “Fortsæt hos Stripe” for at gøre det færdigt."],
  fejl: ["", "Vi kunne ikke åbne Stripe. Prøv igen om lidt."],
  "ikke-sat-op": ["", "Betaling er ikke sat op på Relived endnu."],
};

type SenderAddress = { name: string; address1: string; address2: string | null; zipcode: string; city: string; phone: string | null };

export default async function SellerPayments({ uid, search, displayName }: { uid: string; search: string | null; displayName: string }) {
  const supabase = await createClient();
  const ready = Boolean(getStripe() && createAdminClient());
  const labels = ready && hasShipmondo();
  // Testlabels (Shipmondos sandbox) bliver aldrig scannet. Kun dér kan sælgeren selv markere pakken som afleveret.
  const testLabels = labels && shipmondoSandbox();
  // Med rigtige labels kan sælgeren markere pakken som afleveret med et billede af pakken (0044_afleveret_billede.sql).
  const handin = labels && (await handinReady(supabase));

  // Testkonti hos Stripe gælder ikke med de rigtige nøgler (0043): de vises som "ikke tilknyttet".
  const adminForPayouts = createAdminClient();
  if (adminForPayouts) await retireForeignAccounts(adminForPayouts);

  const [acctQ, ordersQ, resQ, addrQ] = await Promise.all([
    supabase.from("payout_accounts").select("payouts_enabled,details_submitted").eq("user_id", uid).maybeSingle(),
    supabase
      .from("orders")
      .select(
        "id,status,delivery,items_amount,shipping_amount,total_amount,ship_name,ship_line1,ship_line2,ship_postal_code,ship_city,buyer_phone,carrier,tracking,transfer_status,paid_at,sp_carrier,sp_id,sp_name,sp_address,sp_zipcode,sp_city,shipmondo_shipment_id,labelless_code,tracking_status,delivered_at,issue_open,issues:order_issues!order_issues_order_id_fkey(id,reason,message,status,created_at),buyer:profiles!orders_buyer_id_fkey(handle),show:shows!orders_show_id_fkey(title),sales:sales!sales_order_id_fkey(id,price,item:items(name,size,condition))",
      )
      .eq("seller_id", uid)
      .in("status", ["paid", "shipped", "completed", "refunded"])
      .order("paid_at", { ascending: false })
      .limit(60),
    supabase
      .from("sales")
      .select("id,price,created_at,item:items(name,size,condition),buyer:profiles!sales_buyer_id_fkey(handle),order:orders!sales_order_id_fkey(status)")
      .eq("seller_id", uid)
      .eq("status", "reserved")
      .order("created_at", { ascending: true }),
    labels
      ? supabase.from("seller_addresses").select("name,address1,address2,zipcode,city,phone").eq("user_id", uid).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const address = (addrQ.data ?? null) as SenderAddress | null;

  const acct = acctQ.data as { payouts_enabled: boolean; details_submitted: boolean } | null;
  const orders = (ordersQ.data ?? []) as unknown as SellerOrder[];
  const reservations = ((resQ.data ?? []) as unknown as Reservation[]).filter(
    (r) => !r.order || ["pending", "cancelled"].includes(r.order.status),
  );
  const toHandle = orders.filter((o) => o.status === "paid");
  const sent = orders.filter((o) => o.status === "shipped");
  const finished = orders.filter((o) => o.status === "completed" || o.status === "refunded");
  // Gebyr for virksomheder (0049_erhvervsgebyr.sql). Tom for private og for virksomheder med gratis for livstid.
  const fees = await fetchSellerFees(supabase, orders.map((o) => o.id));
  const feeKr = (id: string) => (fees[id]?.settled ? sellerFeeTotal(fees[id]) / 100 : 0);
  const earned = orders.filter((o) => o.status === "completed").reduce((a, o) => a + sellerPayout(o) - feeKr(o.id), 0);
  const needsLabel = toHandle.some((o) => o.sp_id && !o.shipmondo_shipment_id);
  // Afhentning, som køber og sælger begge skal bekræfte (0041_afhentning.sql). Uden filen bekræfter køberen alene.
  const pickups = await fetchPickupMarks(supabase, toHandle.filter((o) => o.delivery === "pickup").map((o) => o.id));
  // Køberens billeder på åbne sager (0038). De ligger i en lukket mappe, så serveren laver links til sælgeren.
  const openIssueIds = orders.flatMap((o) => (o.issue_open ? (o.issues ?? []).filter((i) => i.status === "open").map((i) => i.id) : []));
  const proofAdmin = openIssueIds.length ? createAdminClient() : null;
  const issuePh = proofAdmin ? await issuePhotos(proofAdmin, openIssueIds) : {};
  // Retur i en sag og returfragt, sælgeren skylder (0039). Uden filen: ingen af delene.
  const [returns, debt] = await Promise.all([
    fetchReturns(supabase, orders.filter((o) => o.issue_open).map((o) => o.id)),
    sellerDebt(supabase, uid),
  ]);
  const notice = search ? NOTICE[search] : null;

  return (
    <>
      {notice ? (
        <div className={`notice ${notice[0]}`} role="status">
          <IconInfo />
          <span>{notice[1]}</span>
        </div>
      ) : null}

      {ready ? (
        <div className="box payout" id="udbetaling">
          <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            <IconCard />
            <div>
              <h2 className="h3">Udbetaling</h2>
              <p className="muted" style={{ fontSize: ".9375rem", maxWidth: "52ch" }}>
                {acct?.payouts_enabled
                  ? "Klar. Når køberen har fået sine varer, går pengene for varerne til din bankkonto."
                  : acct?.details_submitted
                    ? "Stripe er ved at tjekke dine oplysninger, eller der mangler noget. Dine penge venter sikkert hos Relived imens."
                    : "Tilknyt din bankkonto via Stripe, så du kan få pengene fra dine salg. Det tager et par minutter og kræver MitID eller ID."}
                {stripeTestMode() ? " (Testmiljø: brug Stripes testoplysninger.)" : ""}
              </p>
            </div>
          </div>
          {acct?.payouts_enabled ? (
            <a className="btn btn-line btn-sm" href="/api/stripe/dashboard">Åbn Stripe</a>
          ) : (
            <a className="btn btn-red btn-sm" href="/api/stripe/connect">{acct ? "Fortsæt hos Stripe" : "Tilknyt udbetaling"}</a>
          )}
        </div>
      ) : null}

      <div className="box">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6, gap: 12, flexWrap: "wrap" }}>
          <h2 className="h3">{toHandle.some((o) => o.delivery === "pickup") ? "Skal sendes eller hentes" : "Skal sendes"}</h2>
          <span className="muted" style={{ fontSize: ".875rem" }}>{earned ? `${krOre(Math.round(earned * 100))} tjent i alt` : ""}</span>
        </div>
        {toHandle.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <p className="fine" style={{ margin: 0 }}>
              Tip: film eller tag et billede, når du lægger varerne i pakken og lukker den. Så kan du vise, hvad du sendte, hvis køberen melder et problem.
            </p>
            {toHandle.map((o) => (
              <div className="seller-order" key={o.id}>
                <div className="so-head">
                  <strong>@{o.buyer?.handle ?? "køber"}</strong>
                  <span className="muted">{o.show?.title} · betalt {at(o.paid_at)}</span>
                  <span className="chip warn">{DELIVERY[o.delivery].short}</span>
                </div>
                <ul className="so-items">
                  {o.sales.map((s) => (
                    <li key={s.id}>
                      <span>{s.item?.name}{s.item && itemMeta(s.item) ? ` · ${itemMeta(s.item)}` : ""}</span>
                      <span className="num">{kr(s.price)}</span>
                    </li>
                  ))}
                  {o.sales.reduce((a, s) => a + s.price, 0) > o.items_amount ? (
                    <li className="so-discount">
                      <span>Samlerabat</span>
                      <span className="num">−{kr(o.sales.reduce((a, s) => a + s.price, 0) - o.items_amount)}</span>
                    </li>
                  ) : null}
                </ul>
                {o.delivery === "ship" && o.sp_id ? (
                  <>
                    <p className="addr">
                      <b>Til {isCarrier(o.sp_carrier) ? `${CARRIERS[o.sp_carrier].name}-pakkeshop` : "pakkeshop"}:</b> {o.sp_name}
                      {o.sp_address ? `, ${o.sp_address}` : ""}, {o.sp_zipcode} {o.sp_city}
                      <br />
                      <b>Modtager:</b> {o.ship_name ?? `@${o.buyer?.handle}`}
                    </p>
                    {o.shipmondo_shipment_id ? (
                      <div className="label-box">
                        <div className="row">
                          <a className="btn btn-red btn-sm" href={`/api/orders/${o.id}/label?format=a4`} target="_blank" rel="noopener">
                            Hent label (A4)
                          </a>
                          <a className="btn btn-line btn-sm" href={`/api/orders/${o.id}/label?format=10x19`} target="_blank" rel="noopener">
                            Labelprinter 10×19
                          </a>
                        </div>
                        {o.labelless_code ? (
                          <p className="fine">
                            Ingen printer? Skriv koden <span className="code-big">{o.labelless_code}</span> tydeligt på pakken.
                          </p>
                        ) : null}
                        <p className="fine">
                          Pak varerne godt ind, sæt labelen på, og aflever pakken i en {isCarrier(o.sp_carrier) ? CARRIERS[o.sp_carrier].name : ""}-pakkeshop.{" "}
                          {handin && !testLabels
                            ? "Tag et billede af pakken, før du afleverer den, og bed om en kvittering i pakkeshoppen."
                            : "Ordren skifter selv til \"Sendt\", når fragtfirmaet har scannet pakken. Det er scanningen, der tæller, så bed om en kvittering i pakkeshoppen, og gem den, til køberen har fået pakken."}
                          {o.tracking ? ` Sporingsnummer ${o.tracking}.` : ""}
                        </p>
                        {o.tracking && isCarrier(o.sp_carrier) ? (
                          <p className="fine">
                            {trackingText(o.tracking_status)}{" "}
                            <a href={CARRIERS[o.sp_carrier].track(o.tracking)} target="_blank" rel="noopener noreferrer">Se sporingen hos {CARRIERS[o.sp_carrier].name}</a>
                          </p>
                        ) : null}
                        {testLabels ? (
                          <div className="row">
                            <HandedIn orderId={o.id} uid={uid} test />
                            <span className="fine">Testlabels bliver ikke scannet. Knappen findes kun i testfasen.</span>
                          </div>
                        ) : handin && !o.issue_open ? (
                          <HandedIn orderId={o.id} uid={uid} />
                        ) : null}
                      </div>
                    ) : labels ? (
                      <LabelMaker
                        orderId={o.id}
                        weights={LABEL_WEIGHTS}
                        hasAddress={Boolean(address)}
                        paidGrams={o.shipping_amount >= PARCELS.large.price ? PARCELS.large.grams : PARCELS.small.grams}
                        paidText={(() => { const p = o.shipping_amount >= PARCELS.large.price ? PARCELS.large : PARCELS.small; return `${p.label.toLowerCase()}, ${p.weight} (${o.shipping_amount} kr)`; })()}
                      />
                    ) : (
                      <p className="fine">Fragtlabels er ikke slået til lige nu. Prøv igen senere.</p>
                    )}
                    <p className="fine">
                      Køberen har betalt fragten. Du får {kr(sellerPayout(o))} for varerne, når køberen har fået pakken.
                      {fees[o.id] ? ` Gebyret for virksomheder (${String(fees[o.id].pct).replace(".", ",")} % af varernes pris plus moms, og Stripes gebyr for betalingen) trækkes fra ved udbetalingen.` : ""}
                    </p>
                  </>
                ) : o.delivery === "ship" ? (
                  <>
                    <address className="addr">
                      <b>Send til:</b> {o.ship_name}
                      <br />
                      {o.ship_line1}
                      {o.ship_line2 ? `, ${o.ship_line2}` : ""}
                      <br />
                      {o.ship_postal_code} {o.ship_city}
                      {o.buyer_phone ? (
                        <>
                          <br />
                          Tlf. {o.buyer_phone}
                        </>
                      ) : null}
                    </address>
                    <p className="fine">Send til nærmeste pakkeshop ved adressen (fx med GLS, PostNord eller DAO). Køberen har betalt {kr(o.shipping_amount)} i fragt, som du får sammen med varerne.</p>
                    <ShipForm orderId={o.id} />
                  </>
                ) : (
                  <>
                    <p className="addr">
                      <b>Afhentning:</b> kontakt {o.ship_name ?? `@${o.buyer?.handle}`}
                      {o.buyer_phone ? ` på ${o.buyer_phone}` : ""} og aftal tid og sted.
                      {pickups?.[o.id] ? "" : " Køberen bekræfter i appen, når varerne er hentet."}
                    </p>
                    {pickups?.[o.id] ? (
                      <PickupConfirm
                        orderId={o.id}
                        role="seller"
                        count={o.sales.length}
                        buyer={Boolean(pickups[o.id].buyer)}
                        seller={Boolean(pickups[o.id].seller)}
                        locked={o.issue_open}
                      />
                    ) : null}
                  </>
                )}
                <IssueNote o={o} photos={issuePh} ret={returns[o.id]} />
                <RefundButton orderId={o.id} amount={kr(o.total_amount)} />
              </div>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ fontSize: ".9375rem" }}>Når nogen har betalt for dine varer, står pakkerne her med adressen.</p>
        )}
      </div>

      {labels ? (
        <div className="box" id="afsender">
          <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: 12 }}>
            <IconBox />
            <div>
              <h2 className="h3">Fragt og afsenderadresse</h2>
              <p className="muted" style={{ fontSize: ".9375rem", maxWidth: "56ch" }}>
                Køberen vælger en DAO- eller GLS-pakkeshop og betaler fragten. Du laver labelen her med ét tryk. Din adresse står
                som afsender, og pakken kommer retur hertil, hvis den ikke bliver hentet.
                {shipmondoSandbox() ? " (Testmiljø: labels er mærket SANDBOX og kan ikke bruges.)" : ""}
              </p>
            </div>
          </div>
          {needsLabel && !address ? (
            <div className="notice" role="status">
              <IconInfo />
              <span>Du har pakker, der venter på en label. Udfyld din adresse først.</span>
            </div>
          ) : null}
          <SenderAddressForm uid={uid} initial={address} fallbackName={displayName} />
        </div>
      ) : null}

      {debt.open > 0 ? (
        <div className="issue-note" data-debt>
          <b>Du skylder {kr(debt.open)} i returfragt</b>
          <span>En køber har fået medhold i en sag og har sendt varen retur til dig. Beløbet trækkes fra din næste udbetaling.</span>
        </div>
      ) : null}

      {sent.length || finished.length ? (
        <div className="box">
          <h2 className="h3" style={{ marginBottom: 6 }}>Sendt og afsluttet</h2>
          <ul className="list">
            {[...sent, ...finished].map((o) => (
              <li key={o.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                <div>
                  <strong>@{o.buyer?.handle ?? "køber"} · {o.sales.length} {o.sales.length === 1 ? "vare" : "varer"}</strong>
                  <span>
                    {o.status === "shipped"
                      ? o.sp_id && sentTrackingText(o.tracking_status)
                        ? `${sentTrackingText(o.tracking_status)}${o.delivered_at ? ` Ordren afsluttes senest ${DELIVERED_COMPLETE_DAYS} dage efter.` : ""}`
                        : `Sendt${o.tracking ? ` · ${o.carrier ?? ""} ${o.tracking}` : ""}. Venter på, at køberen bekræfter.`
                      : o.status === "refunded"
                        ? "Refunderet til køberen."
                        : o.transfer_status === "done"
                          ? "Modtaget. Pengene er sendt til din Stripe-konto."
                          : o.transfer_status === "pending"
                            ? "Modtaget. Pengene venter, til du har tilknyttet udbetaling."
                            : "Modtaget. Udbetalingen bliver forsøgt igen i nat."}
                  </span>
                  {fees[o.id]?.settled ? (
                    <span>
                      Gebyr for virksomheder er trukket fra: −{krOre(sellerFeeTotal(fees[o.id]))} med moms ({krOre(feeParts(fees[o.id]).ex)} uden moms).{" "}
                      <a href="/studio/opgoerelse">Se opgørelsen</a>
                    </span>
                  ) : fees[o.id] && o.status === "completed" ? (
                    <span>Gebyret for virksomheder trækkes fra ved udbetalingen.</span>
                  ) : null}
                  {debt.byOrder[o.id] ? <span>Returfragt fra en tidligere sag er trukket fra: −{kr(debt.byOrder[o.id])}.</span> : null}
                  <IssueNote o={o} photos={issuePh} ret={returns[o.id]} />
                </div>
                <span className="num" style={{ fontWeight: 600 }}>{krOre(Math.round((sellerPayout(o) - feeKr(o.id) - (debt.byOrder[o.id] ?? 0)) * 100))}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {reservations.length ? (
        <div className="box">
          <h2 className="h3" style={{ marginBottom: 4 }}>Købt, men ikke betalt endnu</h2>
          <p className="muted" style={{ fontSize: ".875rem", marginBottom: 6 }}>
            Køberen har {PAY_TIME_TEXT} til at betale, fra showet er slut (eller fra købet, hvis det er et Køb nu). Derefter bliver
            købet annulleret af sig selv, og varen kan sælges igen. Et bud, du har sagt ja til, har {OFFER_PAY_HOURS} timer.
          </p>
          <ul className="list">
            {reservations.map((r) => (
              <li key={r.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 14 }}>
                <div>
                  <strong>{r.item?.name}</strong>
                  <span>@{r.buyer?.handle ?? "køber"} · købt {at(r.created_at)}</span>
                </div>
                <span className="num">{kr(r.price)}</span>
                <CancelReservation saleId={r.id} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!ready ? (
        <p className="fine">
          Betaling er ikke slået til endnu. <Link href="/kurv">Mine køb</Link> viser køberne, at betaling kommer snart.
        </p>
      ) : null}
    </>
  );
}
