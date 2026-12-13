import type { Metadata } from "next";
import Link from "next/link";
import { CrumbsLd } from "@/components/JsonLd";
import { IconBolt, IconBox, IconCamera, IconCard, IconClip, IconList } from "@/components/Icons";
import { feeFreeDay, feeFreeState } from "@/lib/feeFree";
import { og } from "@/lib/og";
import { SELLER_FEE_FROM_TEXT, SELLER_FEE_PCT } from "@/lib/sellerFee";
import { SHOP_OFFER_DAY_TEXT, shopOfferOpen } from "@/lib/shopOffer";

export const metadata: Metadata = {
  title: { absolute: "Sælg live fra butikken – for genbrugsbutikker og restpartier | Relived" },
  description:
    "Genbrugsbutikker og butikker med restpartier kan sælge live på video på Relived. Vis ugens varer frem, svar i chatten, og sælg til kunder, der ikke kommer forbi butikken.",
  alternates: { canonical: "/butikker" },
  openGraph: og("/butikker"),
};

export const revalidate = 300;

/** Siden til butikker: hvad Relived er for en butik, tilbuddet om at sælge gratis for livstid, og hvad der gælder for virksomheder. */
export default async function Butikker() {
  const open = shopOfferOpen();
  const free = await feeFreeState();
  const freeDay = free.active && free.until ? feeFreeDay(free.until) : null;
  return (
    <>
      <section className="phero" aria-labelledby="h-butik">
        <div className="wrap">
          <CrumbsLd items={[["Forside", "/"], ["For butikker", "/butikker"]]} />
          <nav className="crumbs" aria-label="Brødkrummer">
            <Link href="/">Forside</Link>
            <span aria-hidden="true">/</span>
            <span>For butikker</span>
          </nav>
          <h1 className="h1" id="h-butik">Sælg live fra butikken</h1>
          <p className="lede">
            <b>Genbrugsbutikker og butikker med restpartier kan sælge live på Relived.</b> Vis ugens varer frem på video, svar på
            spørgsmål i chatten, og sælg til kunder, der ikke kommer forbi butikken.
          </p>
          {open ? (
            <div className="shop-offer" id="tilbud">
              <span className="label red">Tilbud til butikker</span>
              <h2 className="h2">Sælg gratis for livstid</h2>
              <p>
                Butikker, der er oprettet som sælger med <b>Virksomhed</b> og CVR-nummer senest <b>{SHOP_OFFER_DAY_TEXT}</b>, sælger
                gratis på Relived, så længe de har deres konto. Intet gebyr og ingen procentdel af salget.
              </p>
              <p className="shop-offer-fine">
                Betingelserne står i <Link href="/vilkaar#butikker">vilkårene, punkt 8</Link>.
              </p>
            </div>
          ) : null}
          <div className="ctas">
            <Link className="btn btn-red" href="/opret">Opret gratis konto</Link>
            <Link className="btn btn-line" href="/saadan-virker-det">Sådan virker det</Link>
          </div>
          <ul className="points" style={{ marginTop: 22 }}>
            <li>{open ? "Intet gebyr for at sælge" : "Betal kun, når I sælger"}</li>
            <li>{open ? "Ingen procentdel af salget" : `${SELLER_FEE_PCT} % plus moms og Stripes gebyr`}</li>
            <li>Ingen app at installere</li>
            <li>Pengene direkte på kontoen</li>
          </ul>
        </div>
      </section>

      <section className="sec" aria-labelledby="h-butik-how">
        <div className="wrap" style={{ maxWidth: 860 }}>
          <div className="sec-head" style={{ marginBottom: 24 }}>
            <h2 className="h2" id="h-butik-how">Sådan kommer butikken i gang</h2>
          </div>
          <ol className="steps">
            <li><div><h3>Opret en gratis konto</h3><p>I skal bruge en e-mail. Det tager et par minutter.</p></div></li>
            <li><div><h3>Vælg Virksomhed</h3><p>Under Min konto bliver I sælger. Vælg <b>Virksomhed</b>, og skriv firmanavn og CVR-nummer.{open ? ` Gør det senest ${SHOP_OFFER_DAY_TEXT} for at komme med i tilbuddet.` : ""}</p></div></li>
            <li><div><h3>Opret et show, og læg varer i køen</h3><p>Giv showet en titel og et tidspunkt. For hver vare er navn og pris nok. Showet kommer i programmet under Live nu.</p></div></li>
            <li><div><h3>Gå live fra butikken</h3><p>Vis varerne frem én ad gangen fra en telefon eller en computer. Kunderne køber med ét tryk, og I kan starte lynrunder eller budsalg.</p></div></li>
            <li><div><h3>Pak, send og få pengene</h3><p>Når kunden har betalt, printer I fragtlabelen og afleverer pakken. Når kunden har fået den, går pengene til butikkens bankkonto.</p></div></li>
          </ol>
        </div>
      </section>

      <section className="sec band" aria-labelledby="h-butik-tools">
        <div className="wrap">
          <div className="sec-head">
            <h2 className="h2" id="h-butik-tools">Hvad får butikken med?</h2>
          </div>
          <div className="feat">
            <div><IconCamera /><h3>Studie i browseren</h3><p>Gå live fra telefonen eller computeren uden at installere noget.</p></div>
            <div><IconList /><h3>Kø af varer</h3><p>Varerne står klar i rækkefølge, og I viser den næste med ét tryk.</p></div>
            <div><IconBolt /><h3>Lynrunder og budsalg</h3><p>Lynrunder på ti sekunder til fast pris, eller budsalg på 30 sekunder, hvor det højeste bud vinder.</p></div>
            <div><IconBox /><h3>Fragtlabels med ét tryk</h3><p>Kunden har valgt pakkeshop og betalt fragten. I printer labelen og afleverer pakken hos DAO eller GLS.</p></div>
            <div><IconCard /><h3>Udbetaling til butikkens konto</h3><p>Tilknyt bankkontoen via Stripe. Pengene udbetales, når kunden har fået sine varer.</p></div>
            <div><IconClip /><h3>Sælg også uden at være live</h3><p>Det, der ikke bliver solgt i showet, kan købes bagefter til fast pris med et klip fra showet.</p></div>
          </div>
        </div>
      </section>

      <section className="sec" aria-labelledby="h-butik-rules">
        <div className="wrap" style={{ maxWidth: 860 }}>
          <div className="sec-head" style={{ marginBottom: 18 }}>
            <h2 className="h2" id="h-butik-rules">Det gælder, når I sælger som virksomhed</h2>
          </div>
          <ul className="shop-rules">
            <li>Kunderne kan se firmanavn og CVR-nummer ved jeres varer og shows.</li>
            <li>Kunder, der køber af en virksomhed, har 14 dages fortrydelsesret og 2 års reklamationsret.</li>
            <li>Kunden betaler fragten og køberbeskyttelsen, som er 5 % af varernes pris + 5 kr pr. pakke.{freeDay ? ` Til og med ${freeDay} koster køberbeskyttelsen 0 kr.` : ""}</li>
            <li>I kan komme til at betale returfragten, hvis en kunde får medhold i en sag.</li>
          </ul>
          <p className="shop-offer-fine" style={{ marginTop: 14 }}>
            Det hele står i <Link href="/vilkaar">vilkårene for sælgere</Link> og <Link href="/handelsbetingelser">handelsbetingelserne</Link>.
          </p>
        </div>
      </section>

      <section className="sec" style={{ paddingTop: 0 }} aria-labelledby="h-butik-faq">
        <div className="wrap faq">
          <div className="sec-head">
            <h2 className="h2" id="h-butik-faq">Spørgsmål fra butikker</h2>
          </div>
          <div className="faq-list">
            <details open>
              <summary><h3>Hvad koster det for en butik at sælge?</h3><span className="pm" aria-hidden="true">+</span></summary>
              {open ? (
                <p>
                  Ingenting, hvis I er oprettet som sælger med Virksomhed og CVR-nummer senest {SHOP_OFFER_DAY_TEXT}. Så sælger I gratis,
                  så længe I har jeres konto: intet gebyr og ingen procentdel af salget. Butikker, der kommer til senere, betaler
                  fra {SELLER_FEE_FROM_TEXT} {SELLER_FEE_PCT} % af varernes pris plus moms, og Stripes gebyr for betalingen af varerne. Det trækkes fra, når pengene
                  bliver udbetalt, og butikken får en opgørelse hver måned.
                </p>
              ) : (
                <p>
                  Virksomheder betaler {SELLER_FEE_PCT} % af varernes pris plus moms, og Stripes gebyr for betalingen af varerne. Det trækkes fra,
                  når pengene bliver udbetalt, I betaler kun, når I sælger, og I får en opgørelse hver måned. Butikker, der blev oprettet som sælger med Virksomhed og
                  CVR-nummer senest {SHOP_OFFER_DAY_TEXT}, sælger gratis, så længe de har deres konto.
                </p>
              )}
            </details>
            <details>
              <summary><h3>Hvad betyder &quot;for livstid&quot;?</h3><span className="pm" aria-hidden="true">+</span></summary>
              <p>
                Så længe butikken har sin konto på Relived. Løftet følger butikkens CVR-nummer og kan ikke gives videre til en anden
                virksomhed. Det bortfalder, hvis kontoen bliver slettet, eller hvis vi lukker den, fordi vilkårene er brudt.
              </p>
            </details>
            <details>
              <summary><h3>Hvad er ikke med i tilbuddet?</h3><span className="pm" aria-hidden="true">+</span></summary>
              <p>
                Tilbuddet gælder det at sælge: at oprette en konto, lægge varer op, gå live og sælge. Kunden betaler stadig fragt og
                køberbeskyttelse, og I kan komme til at betale returfragten, hvis en kunde får medhold i en sag. Tilbyder vi senere
                tilvalg, som I selv vælger til, kan de koste noget.
              </p>
            </details>
            <details>
              <summary><h3>Hvilke butikker kan være med?</h3><span className="pm" aria-hidden="true">+</span></summary>
              <p>
                Genbrugsbutikker, vintagebutikker og butikker med restpartier, der sælger som virksomhed med CVR-nummer. Varerne skal
                følge reglerne for, hvad der må sælges på Relived. De står i <Link href="/vilkaar">vilkårene</Link>.
              </p>
            </details>
            <details>
              <summary><h3>Hvad skal vi bruge for at gå live?</h3><span className="pm" aria-hidden="true">+</span></summary>
              <p>
                En telefon eller computer med kamera og en stabil internetforbindelse. Et stativ og godt lys gør billedet bedre, men det er
                ikke et krav. I studiet er der en rundvisning, der viser, hvad hver knap gør.
              </p>
            </details>
          </div>
        </div>
      </section>

      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="cta-band">
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h2 className="h2">{open ? `Kom med senest ${SHOP_OFFER_DAY_TEXT}` : "Butikkens første show kan være i aften"}</h2>
              <p className="lede" style={{ margin: 0 }}>Opret en gratis konto, vælg Virksomhed, og gå live fra butikken.</p>
            </div>
            <div className="ctas">
              <Link className="btn btn-red" href="/opret">Opret gratis konto</Link>
              <Link className="btn btn-line" href="/saelg">Sælg live</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
