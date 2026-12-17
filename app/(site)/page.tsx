import type { Metadata } from "next";
import { og } from "@/lib/og";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import CampaignCards from "@/components/CampaignCards";
import CategoryCards from "@/components/CategoryCards";
import { ItemTile, ShowTile, WelcomeTile } from "@/components/feed/FeedTiles";
import Program from "@/components/feed/Program";
import HowSimple from "@/components/HowSimple";
import ShowPhone from "@/components/ShowPhone";
import HomeCtas from "@/components/feed/HomeCtas";
import RailMine from "@/components/feed/RailMine";
import { IconPlay } from "@/components/Icons";
import ItemCard from "@/components/ItemCard";
import NewsletterForm from "@/components/NewsletterForm";
import RemindButton from "@/components/RemindButton";
import FreeNote from "@/components/FreeNote";
import ReuseCounter from "@/components/ReuseCounter";
import type { FeedItem, ShowWithSeller } from "@/lib/types";
import { campaignFlags } from "@/lib/campaignFlags";
import { campaignState } from "@/lib/campaigns";
import { inBeta, launched } from "@/lib/launch";
import { opening } from "@/lib/opening";
import { feeFreeDay, feeFreeState } from "@/lib/feeFree";
import { SITE_URL } from "@/lib/env";
import { clock, dayLabel } from "@/lib/format";
import { itemImage, showImage } from "@/lib/images";
import { DELIVERY } from "@/lib/pricing";
import { fetchFeed, fetchListing } from "@/lib/queries";
import { reusedCount } from "@/lib/reuse";
import { orgLd } from "@/components/JsonLd";
import { WELCOME_POSTER } from "@/lib/images";

/** Små kort under det store kort og kasserne (12 går op i både 2, 3 og 4 kolonner). */
const FEED_TILES = 12;
/** Varer i rækken "Nyt til salg" øverst. */
const FRESH = 8;
type Tile = { kind: "show"; show: ShowWithSeller } | { kind: "item"; item: FeedItem };

export const revalidate = 30;

// Folk søger på "brugt" langt oftere end på "second hand" (Search Console, december 2026), så "brugt" står først.
// Mens gratis-kampagnen kører, står den i beskrivelsen i Google. Slutdatoen kommer fra Backoffice.
export async function generateMetadata(): Promise<Metadata> {
  const free = await feeFreeState();
  const tail = free.active && free.until ? `0 kr i gebyr til og med ${feeFreeDay(free.until)}.` : "Sælgeren får først pengene, når du har varen.";
  return {
    title: { absolute: "Køb og sælg brugt live på video – second hand | Relived" },
    description: `Se brugte varer live på video, spørg sælgeren i chatten, og køb med ét tryk. ${tail}`,
    openGraph: og("/", { title: "Second hand, du kan se live, før du køber" }),
    alternates: { canonical: "/", languages: { "da-DK": "/", en: "/en", "x-default": "/" } },
  };
}

export default async function Forside() {
  const [{ live, upcoming }, upcomingItems, auctions, forSale, flags, reused, open] = await Promise.all([
    fetchListing(12, 12),
    fetchFeed("upcoming", { limit: 20 }),
    fetchFeed("auctions", { limit: 12 }),
    fetchFeed("for_sale", { limit: 24 }),
    campaignFlags(),
    reusedCount(),
    opening(),
  ]);
  // Varer på budsalg har deres egen række, så de ikke står to gange.
  const soon = upcomingItems.filter((it) => it.sale_type !== "auction");

  // Feedet: det store kort med videoen (altid, også når nogen er live), så shows og varer blandet.
  // Hvem der er live, står i de runde billeder øverst og i de små kort.
  const tiles: Tile[] = [];
  for (const s of live.slice(0, 4)) tiles.push({ kind: "show", show: s });
  // Kommende shows står kun i programmet øverst, ikke også som kort her.
  // Varer uden billede står ikke i feedet (de ligner tomme felter), men stadig i rækkerne længere nede og i showet.
  // Øverst på siden, før det store kort: de nyeste varer til salg med billede og pris.
  const fresh = forSale.filter((it) => itemImage(it)).slice(0, FRESH);
  const usedSale = new Set<string>(fresh.map((it) => it.id));
  const queues = [forSale.filter((it) => !usedSale.has(it.id)), auctions, soon].map((q) => q.filter((it) => itemImage(it)));
  while (tiles.length < FEED_TILES && queues.some((q) => q.length)) {
    for (const q of queues) {
      const it = q.shift();
      if (!it || tiles.length >= FEED_TILES) continue;
      if (tiles.some((t) => t.kind === "item" && t.item.id === it.id)) continue;
      tiles.push({ kind: "item", item: it });
      if (q === queues[0]) usedSale.add(it.id);
    }
  }
  const moreForSale = forSale.filter((it) => !usedSale.has(it.id)).slice(0, 10);
  // Det store kort: det næste show med nedtælling, ellers et klip fra et show, hvis der er et.
  const nextShow = upcoming.find((s) => s.starts_at && new Date(s.starts_at).getTime() > Date.now()) ?? null;
  const heroClip = forSale.find((it) => it.clip_path && itemImage(it)) ?? null;
  const camp = campaignState(new Date(), flags);
  const campTitle =
    camp.gf.phase !== "over" && camp.jk.phase !== "over"
      ? "Vær med til Green Friday og julekalenderen"
      : camp.jk.phase !== "over"
        ? "Vær med til julekalenderen"
        : camp.gf.phase !== "over"
          ? "Vær med til Green Friday"
          : "Få ugens shows i din indbakke";

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      orgLd(),
      { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: "Relived", alternateName: "relived.dk", url: `${SITE_URL}/`, inLanguage: "da-DK", publisher: { "@id": `${SITE_URL}/#organisation` } },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      {/* Stillbilledet til videoen øverst er sidens største element: bed browseren hente det før alt andet. */}
      <link rel="preload" as="image" href={WELCOME_POSTER} type="image/webp" fetchPriority="high" />
      {/* Forsiden: toppen, det store kort i fuld bredde, kasserne under det (på mobil efter kortene), så shows og varer. */}
      <div className="wrap home-feed">
        <div className="feed-top">
          <div className="feed-head">
            {live.length ? (
              // Når nogen er live, er linjen øverst et link til showet. På telefonen er det en rød knap, så køberne kan
              // gå direkte ind fra første skærm.
              <Link
                className="label red feed-eyebrow feed-live-cta"
                href={live.length === 1 && live[0].seller?.handle ? `/live/${live[0].seller.handle}` : "/live"}
              >
                <span className="live-dot" aria-hidden="true" />
                {`${live.length} ${live.length === 1 ? "sælger er" : "sælgere er"} live nu`}
                <span className="feed-live-go"> · Se med</span>
              </Link>
            ) : open ? null : (
              // Mens åbningen er i gang, står "Vi er åbne" allerede i bjælken øverst.
              <span className="label brass feed-eyebrow">Lights. Camera. Relived.</span>
            )}
            {/* Mens åbningen er i gang (lib/opening.ts), er overskriften kort, så billedet kan ses på første skærm på telefon. */}
            <h1 id="h-forside" className="h1 feed-h1">
              {open ? (
                <>Brugte varer, solgt <em className="s">live</em></>
              ) : (
                <>Second hand, du kan se <em className="s">live</em>, før du køber</>
              )}
            </h1>
            <p className="feed-lede">
              {open
                ? "Se varen på video, spørg sælgeren i chatten, og køb med ét tryk."
                : "Brugt, som ny eller med prismærket på. Se varen på video, spørg sælgeren i chatten, og køb med ét tryk."}
            </p>
            {/* De to veje ind, lige under overskriften: sælg eller opret en konto. Afløser de to kort "Til sælgere" og "Til købere". */}
            {open ? <HomeCtas /> : null}
          </div>

          {/* På telefon står det store kort med billedet lige efter overskriften, og denne blok kommer under det. */}
          <div className="feed-sub">
            <p className="feed-new"><a href="#saadan">Ny her? Se, hvordan det virker, i tre trin</a></p>
            <FreeNote />
            <ReuseCounter n={reused} />
          </div>

          <nav className="feed-tabs" aria-label="Vis">
            <Link href="/" aria-current="page">For dig</Link>
            <Link href="/live">
              {live.length ? <span className="live-dot" aria-hidden="true" /> : null}
              Live nu
            </Link>
            <Link href="/budsalg">Budsalg</Link>
            <Link href="/til-salg">Til salg</Link>
            <Link href="/klip">Klip</Link>
            <Link href="/foelger">Følger</Link>
          </nav>

          <Program live={live} upcoming={upcoming} />

          {fresh.length ? (
            <section className="fresh" aria-labelledby="h-fresh">
              <div className="prog-head">
                <h2 className="prog-h" id="h-fresh">Nyt til salg</h2>
                <Link className="prog-more" href="/til-salg">Se alt til salg</Link>
              </div>
              <div className="fresh-row">
                {fresh.map((it, i) => (
                  <ItemCard key={it.id} item={it} priority={i < 3} />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <section className="feed-hero" aria-labelledby="h-feed">
          <h2 className="sr-only" id="h-feed">Hvem er live, og hvad er til salg lige nu?</h2>
          <div className="feed-grid sparse">
            <WelcomeTile hasItems={forSale.length > 0} launched={launched()} liveCount={live.length} next={nextShow} clip={heroClip} />
          </div>
        </section>

        {/* Til den, der er logget ind: åbne bud og samlerabat. Fylder ingenting, når der ikke er noget. */}
        <div className="feed-mine">
          <RailMine />
        </div>

        {tiles.length ? (
          <section className="feed-tiles" aria-label="Shows og varer">
            <div className="feed-grid">
              {tiles.map((t) =>
                t.kind === "show" ? <ShowTile key={`s${t.show.id}`} show={t.show} /> : <ItemTile key={`i${t.item.id}`} item={t.item} />,
              )}
            </div>
            <div className="feed-more">
              <Link className="btn btn-line" href="/til-salg">Se alt til salg</Link>
              <Link className="btn btn-line" href="/live">Se hvem der går live</Link>
            </div>
          </section>
        ) : null}

        {/* Kasserne står under shows og varer: først det, man kan købe, så forklaringerne. */}
        <aside className="feed-rail" aria-label="Kom godt i gang">
          <section className="rail-box" aria-labelledby="h-rail-tryg">
            <h2 className="rail-h" id="h-rail-tryg">Tryg handel</h2>
            <ul className="rail-checks">
              <li>Sælgeren får først pengene, når du har varen.</li>
              <li>Alt fra samme sælger i én pakke, fra {DELIVERY.ship.price} kr til pakkeshop.</li>
              <li>Er varen ikke som vist, melder du et problem, og pengene venter.</li>
            </ul>
            <Link className="rail-link" href="/saadan-virker-det#priser">Priser, fragt og rabat</Link>
          </section>
        </aside>


        {/* Nyhedsbrev med reklame for de næste kampagner (slås til i Backoffice → Nyhedsbrev). Kortene forsvinder,
            når kampagnerne er slut. */}
        {flags.home ? (
          <section className="camp" aria-labelledby="h-camp">
            <div className="camp-head">
              <span className="label red">Nyhedsbrev</span>
              <h2 className="camp-h" id="h-camp">{campTitle}</h2>
              <p>
                {camp.active
                  ? "Skriv dig op, så sender vi en mail, før showene starter."
                  : "Skriv dig op, så sender vi ugens shows og de bedste fund."}
              </p>
            </div>
            <CampaignCards flags={flags} sellerLink />
            <NewsletterForm source="nyhedsbrev-forside" />
          </section>
        ) : null}
      </div>

      <ItemRow id="budsalg" title="Kommende budsalg – byd med live" items={auctions} link={{ href: "/budsalg", label: "Se alle budsalg" }} />
      <ItemRow
        id="h-til-salg"
        title="Til salg nu – køb til fast pris"
        items={moreForSale}
        link={{ href: "/til-salg", label: "Se alt til salg" }}
        extra={moreForSale.some((i) => i.clip_path) ? { href: "/klip", label: "Swipe gennem klip" } : undefined}
      />

      <section className="sec band" id="saadan" aria-labelledby="h-how">
        <div className="wrap how2">
          <div className="how2-head">
            <span className="label brass">Tre trin</span>
            <h2 className="h2" id="h-how">Sådan gør du</h2>
          </div>
          <div className="how2-body">
            <HowSimple />
            <ShowPhone />
          </div>
        </div>
      </section>

      <section className="sec tight" aria-labelledby="h-kategorier">
        <div className="wrap">
          <div className="row-head">
            <h2 className="h2" id="h-kategorier">Hvad kan du købe brugt på Relived?</h2>
            <Link className="btn btn-line" href="/kategori">Alle kategorier</Link>
          </div>
          <CategoryCards />
        </div>
      </section>

      <section className="sec" aria-labelledby="h-saelg">
        <div className="wrap">
          <article className="panel img sell-panel">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/sell-phone-v2.jpg" alt="En sælger viser en lædertaske frem til telefonen på stativet, med trøjer og et tøjstativ ved siden af" loading="lazy" />
            <span className="label red">Til sælgere</span>
            <h2 className="h2" id="h-saelg" style={{ maxWidth: "16ch" }}>Har du selv noget, der skal videre?</h2>
            <p style={{ maxWidth: 520, color: "rgba(246,240,235,.88)" }}>
              Sælg brugte fund, ubrugte fejlkøb og nye restpartier live. Gå live fra stuen eller butikken, og sælg en hel bunke på
              én aften i stedet for at lægge annoncer op én ad gangen. {inBeta() ? "Det er gratis at sælge, mens vi er i beta." : "Det er gratis at sælge."}
            </p>
            <Link className="btn btn-ivory" href="/saelg">Sådan sælger du live</Link>
          </article>
        </div>
      </section>
    </>
  );
}

/** En vandret række med ting (forsiden). Vises ikke, når der ikke er noget. */
function ItemRow({
  id,
  title,
  items,
  link,
  extra,
}: {
  id: string;
  title: string;
  items: FeedItem[];
  link: { href: string; label: string };
  extra?: { href: string; label: string };
}) {
  if (!items.length) return null;
  return (
    <section className="sec tight" aria-labelledby={id}>
      <div className="wrap">
        <div className="row-head">
          <h2 className="h2" id={id}>{title}</h2>
          {extra ? (
            <div className="row-head-btns">
              <Link className="btn btn-line" href={extra.href}>
                <IconPlay width={14} height={14} />
                {extra.label}
              </Link>
              <Link className="btn btn-line" href={link.href}>{link.label}</Link>
            </div>
          ) : (
            <Link className="btn btn-line" href={link.href}>{link.label}</Link>
          )}
        </div>
        <div className="icards-scroll" style={{ "--n": items.length } as React.CSSProperties}>
          <div className="icards">
            {items.map((it) => (
              <ItemCard key={it.id} item={it} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
