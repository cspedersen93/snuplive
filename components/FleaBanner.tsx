import Link from "next/link";

/** Banneret på forsiden for det faste show hver søndag og torsdag kl. 20.00. I december hedder det Reliveds Julemarked, ellers Reliveds Loppemarked. */
export default function FleaBanner() {
  return (
    <section className="flea" aria-labelledby="h-flea">
      <div className="flea-text">
        {/* Logoet står i stedet for ordet "Reliveds" i overskriften. */}
        <h2 className="flea-h" id="h-flea">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="flea-logo" src="/img/logo.svg" alt="Reliveds" width={142} height={48} />
          Julemarked
        </h2>
        <p className="flea-lede">Køb julegaver til en god pris. Brugte varer og varer, der er som nye, bliver solgt live.</p>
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
