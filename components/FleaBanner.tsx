import Link from "next/link";

/** Banneret på forsiden for Reliveds Loppemarked: det faste show hver søndag og torsdag kl. 20.00. */
export default function FleaBanner() {
  return (
    <section className="flea" aria-labelledby="h-flea">
      <div className="flea-text">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="flea-logo" src="/img/logo.svg" alt="Relived" width={142} height={48} />
        <h2 className="flea-h" id="h-flea">
          Reliveds <br />
          Loppemarked
        </h2>
        <p className="flea-lede">Brugte varer bliver solgt live. Kom med, byd ind i chatten, og gør et godt køb.</p>
      </div>
      <div className="flea-side">
        <ul className="flea-days">
          <li>
            <span className="flea-day">Hver søndag</span>
            <span className="flea-time">kl. 20.00</span>
          </li>
          <li>
            <span className="flea-day">Hver torsdag</span>
            <span className="flea-time">kl. 20.00</span>
          </li>
        </ul>
        <Link className="btn btn-red" href="/live">Se næste show</Link>
      </div>
    </section>
  );
}
