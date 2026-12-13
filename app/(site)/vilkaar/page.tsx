import type { Metadata } from "next";
import Link from "next/link";
import CompanyInfo from "@/components/CompanyInfo";
import LegalPage from "@/components/LegalPage";
import { COMPANY } from "@/lib/company";
import { feeFreeDay, feeFreeState } from "@/lib/feeFree";
import { OFFER_PAY_HOURS, PAY_TIME_TEXT } from "@/lib/pricing";
import { og } from "@/lib/og";
import { SELLER_FEE_FROM_TEXT, SELLER_FEE_PCT, SELLER_FEE_VAT_PCT } from "@/lib/sellerFee";
import { SHOP_OFFER_DAY_TEXT } from "@/lib/shopOffer";

export const metadata: Metadata = {
  title: "Vilkår for brugere og sælgere",
  description:
    "Vilkår for at bruge og sælge på Relived: konto, regler for varer og shows, anmeldelser, gebyrer, udbetaling og indberetning til Skattestyrelsen.",
  alternates: { canonical: "/vilkaar" },
  openGraph: og("/vilkaar"),
};

export const revalidate = 300;

export default async function Vilkaar() {
  const free = await feeFreeState();
  const freeDay = free.active && free.until ? feeFreeDay(free.until) : null;
  return (
    <LegalPage title="Vilkår for brugere og sælgere" crumb="Vilkår" updated="13. december 2026">
      <p className="lede">
        Vilkårene gælder for alle, der bruger Relived. Del B gælder også for sælgere. Når du køber, gælder også{" "}
        <Link href="/handelsbetingelser">handelsbetingelserne</Link>.
      </p>
      <CompanyInfo />

      <h2>Del A: For alle</h2>

      <h3>1. Din konto</h3>
      <p>
        Du skal være fyldt 18 år for at købe og sælge. Du logger ind med din e-mail og må kun have én konto. Du er ansvarlig for det,
        der sker på din konto, og dit brugernavn må ikke udgive sig for at være en anden.
      </p>

      <h3>2. Regler for varer, shows og chat</h3>
      <p>Det er ikke tilladt at sælge eller vise:</p>
      <ul>
        <li>ulovlige, stjålne eller forfalskede varer (kopivarer)</li>
        <li>våben, medicin, tobak, alkohol, levende dyr og fødevarer</li>
        <li>varer, der er farlige eller kaldt tilbage</li>
        <li>nøgenhed, vold, chikane, trusler eller hadefulde udtalelser i shows og chat</li>
      </ul>
      <p>Køb og salg skal ske gennem Relived. Du må ikke bede andre om at betale uden om siden.</p>

      <h3>3. Anmeld noget, der ikke er i orden</h3>
      <p>
        Alle kan anmelde en vare, et show eller en profil med knappen <b>Anmeld</b>, også uden at være logget ind. Vi læser alle
        anmeldelser og fjerner det, der er ulovligt eller strider mod vilkårene. Fjerner vi noget, får den, der lagde det op, besked
        om hvorfor. Er du uenig i en afgørelse, kan du skrive til {COMPANY.email}, så ser vi på den igen.
      </p>
      <p>Bryder en bruger vilkårene flere gange eller groft, kan vi lukke kontoen.</p>

      <h3>4. Bedømmelser</h3>
      <p>
        Når en handel er afsluttet, kan køberen give sælgeren 1–5 stjerner og en kort kommentar. Bedømmelsen kan ses af alle sammen
        med køberens brugernavn. Bedømmelser skal være ærlige og handle om selve handlen. Vi fjerner bedømmelser, der er krænkende
        eller ikke handler om handlen.
      </p>

      <h3>5. Sådan sorterer vi varerne</h3>
      <p>
        Ingen sælger kan betale sig til en bedre plads. Læs mere under{" "}
        <Link href="/saadan-virker-det#sortering">Sådan sorterer vi</Link>.
      </p>

      <h2>Del B: For sælgere</h2>

      <h3>6. Privat eller erhverv</h3>
      <p>
        Når du bliver sælger, oplyser du, om du sælger som privatperson eller som virksomhed. Køberne kan se det ved dine varer og shows.
        Sælger du varer, du har købt for at sælge dem videre, eller sælger du jævnligt for at tjene penge, er du erhvervsdrivende og
        skal vælge erhverv med firmanavn og CVR-nummer. Som erhvervssælger skal du overholde reglerne om fortrydelsesret og
        reklamation, og dine priser skal være med moms, hvis du er momsregistreret.
      </p>
      <p>
        Vi kan bede dig bekræfte, hvem du er, med MitID, før du går live. Du skal være fyldt 18 år, og det samme MitID må kun bruges
        på én sælgerkonto. Køberne ser mærket MitID-bekræftet ved dine varer og shows.
      </p>

      <h3>7. Dine varer</h3>
      <ul>
        <li>Du må kun sælge varer, du ejer, og som må sælges. Kopivarer og efterligninger af mærkevarer er forbudt.</li>
        <li>
          Mærkevarer (fx Louis Vuitton, Gucci, Chanel, Hermès, Prada, Dior og Rolex) og varer i kategorien Luksus til 1.000 kr eller
          mere skal ægthedstjekkes af Relived, før de kan vises live eller købes. Du sender nærbilleder af logo, koder og syninger fra
          dit studie eller under Til salg, og vi godkender eller afviser. Er en vare falsk, får køberen alle pengene tilbage, og vi kan lukke din konto.
        </li>
        <li>Skønhedsprodukter (makeup, hudpleje og parfume) må kun sælges, hvis de er nye og uåbnede.</li>
        <li>Beskriv varen ærligt, og vis fejl og slid tydeligt på video.</li>
        <li>
          Når du viser en vare frem i et show, gemmer vi det billede, hvor varen ses bedst. Trykker du Film varen, gemmer vi også et klip på op til 15 sekunder med lyd. Bliver varen ikke solgt,
          vises klippet på varens side, så køberne kan se den bagefter. Du giver os lov til at vise billedet og klippet på Relived,
          så længe varen ligger her. Du kan slette klippet under Til salg i dit studie.
        </li>
        <li>
          Lægger du en videoannonce op (Sælg med video), kan varen købes med det samme til den pris, du har sat. Videoen og de
          billeder, du vælger, vises på varens side og under Klip, så længe varen ligger her. Videoen må kun vise varen, ikke
          andre personer, der ikke har sagt ja til det.
        </li>
        <li>
          Sælger I flere sammen i ét show (Gæst i showet), er hver sælger selv ansvarlig for sine egne varer: beskrivelsen,
          ægtheden, at sende dem og at svare på klager. Værten er ikke ansvarlig for gæsternes varer, og gæsterne er ikke ansvarlige
          for værtens. Værten styrer showet og kan tage en gæst ud af det.
        </li>
        <li>Prisen, du sætter, og et vindende bud er bindende for dig.</li>
        <li>Send pakken inden 3 hverdage efter, at køberen har betalt, eller aftal afhentning med køberen.</li>
      </ul>

      <h3>8. Gebyrer</h3>
      <p>
        <b>Det er altid gratis at sælge som privat på Relived.</b> Vi tager ikke gebyr for at oprette en konto, lægge varer op, gå live
        eller sælge, og vi tager ikke en procentdel af dit salg. Du får hele det beløb, varen er solgt for.
      </p>
      <p>
        Køberen betaler fragten og køberbeskyttelsen, som er 5 % af varernes pris + 5 kr pr. pakke.{freeDay ? ` Til og med ${freeDay} koster køberbeskyttelsen 0 kr for køberen.` : ""}
      </p>
      <p>
        Det eneste, du som sælger kan komme til at betale, er returfragten, hvis en køber får medhold i en sag (se punkt 9).
      </p>
      <p id="butikker">
        <b>Gebyr for virksomheder.</b> Sælger du som virksomhed, er det gratis til og med {SHOP_OFFER_DAY_TEXT}. Fra {SELLER_FEE_FROM_TEXT} betaler
        virksomheder et gebyr for hvert salg. Gebyret gælder ordrer, der bliver betalt fra den dato, og består af to dele:
      </p>
      <ul>
        <li>{SELLER_FEE_PCT} % af varernes pris. Prisen er uden moms, og {SELLER_FEE_VAT_PCT} % moms lægges oveni.</li>
        <li>
          Den del af gebyret til vores betalingspartner Stripe, der svarer til varernes pris. Køberen betaler også fragt og
          køberbeskyttelse i samme betaling, og den del af Stripes gebyr betaler du ikke. Beløbet er med moms.
        </li>
      </ul>
      <p>
        Gebyret trækkes fra, når pengene for ordren bliver udbetalt. Du kan se beløbene uden moms, momsen og beløbet med moms på
        hver ordre i dit studie, i mailen om udbetalingen og i din opgørelse for måneden. Bliver en ordre refunderet til
        køberen, betaler du intet gebyr for den.
      </p>
      <p>
        <b>Gratis for livstid for butikker, der er med fra start.</b> Er din virksomhed oprettet som sælger med Virksomhed og
        CVR-nummer senest {SHOP_OFFER_DAY_TEXT}, kommer den ikke til at betale gebyr for at oprette en konto, lægge varer op, gå live
        eller sælge, og vi tager ikke en procentdel af salget. Det gælder, så længe virksomheden har sin konto på Relived, og gebyret
        for virksomheder ovenfor gælder ikke for den.
      </p>
      <ul>
        <li>Løftet følger virksomhedens CVR-nummer og kan ikke overdrages til en anden virksomhed.</li>
        <li>Løftet bortfalder, hvis kontoen bliver slettet, eller hvis vi lukker den, fordi vilkårene er brudt.</li>
        <li>
          Løftet gælder det at sælge. Køberen betaler stadig fragt og køberbeskyttelse, du kan stadig komme til at betale returfragten
          (punkt 9), og tilvalg, som vi senere tilbyder, og som du selv vælger til, kan koste noget.
        </li>
      </ul>

      <h3>9. Betaling og udbetaling</h3>
      <p>
        For at få penge for dine salg opretter du en konto hos Stripe, som tjekker din identitet og din bankkonto. Stripes egne
        vilkår gælder for den konto. Pengene bliver sendt til din bankkonto, når køberen har fået varerne. Har køberen meldt et
        problem, venter pengene, til sagen er afgjort. Betaler køberen ikke inden {PAY_TIME_TEXT} efter, at showet er slut (eller efter
        et Køb nu), bliver købet annulleret, og varen kan sælges igen. Et bud, du har sagt ja til, har køberen {OFFER_PAY_HOURS} timer til at betale.
      </p>
      <p>
        <b>Retur, når køberen får medhold.</b> Melder en køber et problem, og giver Relived køberen medhold, fordi varen ikke var
        som vist eller beskrevet, sender køberen varen retur til dig, og køberen får pengene tilbage. Du betaler returfragten.
        Relived lægger ud for returlabelen og trækker beløbet fra dine næste udbetalinger. Du kan se beløbet i dit studie.
      </p>

      <h3>10. Skat og indberetning til Skattestyrelsen</h3>
      <p>
        Relived skal efter reglerne om digitale platforme (DAC7) hvert år indberette sælgere, der har mindst 30 salg eller har solgt
        for mere end 2.000 euro i løbet af året. Vi indberetter navn, adresse, CPR- eller CVR-nummer, fødselsdato, bankkonto og dine
        salg pr. kvartal. Nærmer du dig grænsen, beder vi dig om de oplysninger, vi mangler. Du er selv ansvarlig for at betale den
        skat, der skal betales af dine salg.
      </p>

      <h3>11. Hvis vi lukker en konto eller fjerner en vare</h3>
      <p>
        Vi kan fjerne en vare eller lukke en sælgerkonto, hvis vilkårene bliver brudt. Du får besked om hvorfor. Ordrer, der allerede
        er betalt, bliver gjort færdige eller refunderet.
      </p>

      <h2>Del C: Det sidste</h2>
      <h3>12. Ændringer, ophør og lovvalg</h3>
      <p>
        Vi kan ændre vilkårene og giver besked på siden eller på mail, før større ændringer gælder. Du kan altid slette din konto ved at
        skrive til {COMPANY.email}. Dansk ret gælder.
      </p>
    </LegalPage>
  );
}
